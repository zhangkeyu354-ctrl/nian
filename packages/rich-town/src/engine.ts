// 大富翁规则引擎：纯数据状态 + 待决定（pend）。同一颗种子和同一串操作一定得到同一局，方便服务器裁定和重放。
import { MAPS, STREETS, TILES, type GameMap, type TileId } from "./map.ts";
import { GUESTS, BIG, BIGS, BLACK, CARD, CARDS, CHANCES, COMPANIES, CROOK, CROOKS, FATES, GOALS, GOD, GODS, FIRMS, FREE, LAB, HORSES, HORSE_NAMES, LOOKS, MAGICS, MINIS, NEWS, PUBLIC, NPC, NPCS, PET, PETS, POLICIES, ROLES, SALE, TASKS, TOOLS, type BigType, type CardId, type CrookId, type Fx, type GodId, type MiniId, type NewsId, type NpcId, type PetId, type RoleId } from "./content.ts";

export const RULES = {
  cash: 10000, pt: 60, /** 开局每人一样的小道具，照《大富翁4》：路障、地雷、定时炸弹、机器娃娃、遥控骰子、机器工人各一个；其他的都要买或者挣 */ start: ["remote", "block", "mine", "bomb", "doll", "build"] as CardId[], hand: 9, /** 开房间能选的初始资金 */ cashes: [5000, 10000, 15000, 20000, 30000, 50000], /** 一个月几轮：每月第 5 轮开奖和分红，月底发利息 */ month: 10, /** 坐牢、住院停几回合。原版地雷 3，炸弹、飞弹和陷害 5，玩家反馈太久，都改成 2 */ days: { hosp: 2, blast: 2, frame: 2 }, /** 酒店住几晚、每晚收几成租 */ hotel: { nights: 3, rate: 0.5 }, /** 四大恶人：保一个要多少点券、最多走几步、强盗抢几成存款、流氓勒索几成地价 */ crook: { cost: 300, steps: 60, rob: 0.3, thug: 0.5 }, /** 宝箱里的点券，每月来一个 */ chest: 500, /** 公司收费：石油每步、旅游每天、电脑起价和每轮涨多少；百货每 1 点券算几元 */ firm: { oil: 100, tour: 300, tech: 200, techUp: 25, shop: 3 },
  wage: { big: 1000, mid: 800, small: 600 }, /** 营业额：每次到银行，每块地按地价收 13%，每多一层再加 5%；走近路打折（折扣写在地图里） */ trade: 0.13, tradeUp: 0.05, tradeCap: 4500, /** 最后一名每次到银行多领的补助 */ aid: 500, aidPt: 25,
  curve: [0.45, 1.1, 2, 3, 4, 5], maxLevel: 5, /** 走到自己的地，一次最多盖几层 */ buildMax: 1, upCost: 0.32, rentCap: 4000, raise: 1.5,
  /** 小游戏发点券，按长短分三档。道具大多 25 到 50 点券：赢一场大约够买一件，垫底只有零头 */ miniAll: [[40, 24, 14, 8], [50, 30, 18, 8], [60, 36, 22, 8]], miniDuel: [[32, 8], [40, 10], [50, 10]], miniCapPt: 10, betPrize: 10, /** 合作还是背叛四轮最多拿多少 */ betrayMax: 44,
  god: 7, interest: 0.1, feeFromDeposit: 0.1, loanMax: 4000, loanRate: 0.1, sellBack: 0.7, relief: 3000,
  dest: { cash: 300, pt: 20 }, stock: { start: 100, float: 100, maxEach: 60, min: 30, max: 300, /** 一轮最多涨跌几成，到了就是涨停、跌停 */ limit: 0.15, /** 红卡、黑卡管几轮 */ card: 3, /** 每家公司每轮自己做生意，最多赚或亏多少 */ trade: 400, /** 自己做生意（五家脾气不同，百货最稳，电脑最猛）、客人付钱、大盘，各能带动股价多少 */ sway: [0.1, 0.16, 0.13, 0.16, 0.21], guest: [0.05, 14000], tide: 0.04, back: 0.05, /** 换老板股价跳多少 */ boss: 0.05, /** 名下的街净盖一层涨多少，拆一层就跌多少，一轮最多动多少 */ work: 0.04, workMax: 0.08, /** 大家净买一股涨多少，卖一股就跌多少，一轮最多动多少 */ flow: 0.002, flowMax: 0.04, /** 股市大涨、回落的新闻 */ news: 0.12 }, /** 公共事件：每几轮一次；拆迁赔现值的几倍；晚会一人最多捐多少 */ show: { every: 5, pay: 1.5, give: 2000 },
  lotto: { price: 1000, seed: 1000, numbers: 10 }, bombSteps: 15, bail: 30,
  /** 连锁店：全图开几间，每间就收多少 */ chain: [0, 700, 1100, 1500, 1900, 2300, 2700], /** 抵押：拿几成，赎回多付一成，几轮没赎就归银行 */ mortgage: 0.5, redeem: 0.55, mortRounds: 6,
  /** 路障、地雷、飞弹前后各够得到几格（专精的角色翻倍）；牛仔用掉路障有几成机会拿回来 */ reach: 10, lasso: 0.5,
  metro: 200, task: 1, poolTake: { rate: 0.2, max: 1000 }, black: { rate: 0.5, fake: 0.25 }, friendLoan: { max: 2000, rounds: 5, rates: [0.1, 0.2] },
  /** 大奖赛：每月底一次，奖金由银行出，不动乐透的奖金池 */ grand: { every: 10, cash: 600, split: [0.45, 0.33, 0.22] }, mayorEvery: 6, bountyLead: 300, bountyCard: 500, goal: 1000, award: 200, guess: 300, last: { cash: 800, pt: 30 }, endRent: 1.2, endRounds: 5,
  duelPt: 20, duelCash: 500, target: 27000, knockMax: 65, fund: { in: 500, out: 900, back: 250 }, /** 还贷卡拿走几成存款 */ skim: 0.25,
};
/** 标准局轮数，按人数。 */
export const ROUNDS: Record<number, number> = { 2: 50, 3: 45, 4: 40, 5: 35, 6: 32, 7: 28, 8: 25 };
/** 短局轮数 */
export const SHORT = 16;

export interface Mode { /** 局长：短、标准、长 */ len?: "short" | "normal" | "long"; /** 两人一队（人数要是 4、6、8） */ team?: boolean; /** 每人在哪队，没给就是坐对面的两个人一队 */ teams?: number[]; /** 先到目标资产就赢 */ goal?: boolean; garage?: boolean; target?: number | null; /** 破产出局，打到剩一个 */ knock?: boolean; /** 角色技能 */ roles?: boolean; /** 开局每人多少钱，没给就是 RULES.cash */ cash?: number; /** 神仙、随从、怪人、宝箱、礼物箱要正好停在那格才算；没有就是路过也算 */ exact?: boolean }
export interface Regret { text: string; cash?: number; tile?: TileId }
export interface Player {
  cash: number; dep: number; loan: number; pt: number; pos: TileId; cards: CardId[]; stocks: number[]; /** 手里每家股票一共花了多少钱买的，算买入价用；送的按当时股价算。老存档没有 */ paid?: number[];
  god: { id: GodId; left: number } | null; pet: { id: PetId; n: number } | null; bomb: number; /** 车：0 走路，2 机车，3 汽车，也就是最多掷几颗 */ car: number; truck: number; /** 乌龟卡还剩几回合 */ turtle: number; stuck: number; where: "hosp" | "jail" | "trip" | "hotel" | null; /** 为什么停在那里，跳过回合时告诉大家 */ why?: string; back: boolean; stay: boolean; /** 梦游还剩几回合。害人的人在自己回合里中招（反弹、复仇）记 3，下回合才开始；老存档是 true，算 1 */ sleep: number | boolean; /** 身上的炸弹是谁放的，复仇卡用 */ bombBy?: number;
  trap: boolean; coupon: boolean; via: "big" | "mid" | "small"; since: number; lotto: number[]; broke: number; out: number; task: { id: string; base: number; left: number } | null; goal: string; role: RoleId | null; last: boolean; regret: Regret | null; stat: Record<string, number>;
}
export interface Prop { owner: number; lv: number; type?: BigType | "chain"; /** 抵押中：还要几元赎回、还剩几轮 */ mort?: { due: number; left: number }; guest?: { p: number; left: number }; /** 这块地收过、还没被间谍拿走的租金 */ fee?: number }
export interface Debt { from: number; to: number; due: number; left: number }
export type Stake = "prize" | "pt" | "card" | "cash" | "lot";
export interface StakeInfo { kind: Stake; mine?: TileId; theirs?: TileId }
export type Pend =
  | { k: "act"; p: number } | { k: "free"; p: number; who: number[]; crooks: CrookId[] } | { k: "firm"; p: number; co: number } | { k: "site"; p: number; fee: boolean } | { k: "fork"; p: number; options: TileId[]; left: number }
  | { k: "bank"; p: number; wage: number } | { k: "shop"; p: number; black?: boolean; offer: { id: CardId; cost: number }[] }
  | { k: "buy"; p: number; tile: TileId; price: number } | { k: "rent"; p: number; tile: TileId; amount: number; buyout: number; /** 酒店要住几晚 */ nights?: number }
  | { k: "build"; p: number; tile: TileId } | { k: "chance"; p: number; idx: number } | { k: "magic"; p: number; ids: string[] } | { k: "metro"; p: number; options: TileId[] } | { k: "task"; p: number; ids: string[] }
  | { k: "lotto"; p: number } | { k: "stake"; p: number } | { k: "bj"; p: number; stake: number; me: number[]; house: number[] }
  | { k: "duel"; p: number } | { k: "wager"; p: number; from: number; stake: StakeInfo } | { k: "deal"; p: number; from: number; tile: TileId; price: number } | { k: "lend"; p: number; from: number; n: number; rate: number }
  | { k: "react"; p: number; by: number; card: CardId; x: Action; options: CardId[] } | { k: "guess"; p: number; by: number; card: CardId } | { k: "policy"; p: number; ids: string[] }
  | { k: "mini"; p: -1; game: MiniId; who: number[]; seed: number; got: Record<number, number>; bets: Record<number, number>; all: boolean; grand?: number; hero?: number; stake?: StakeInfo; prize?: CardId }
  | { k: "auction"; p: -1; tile: TileId; got: Record<number, number>; from?: number; /** 用拍卖卡的人：收钱，不能出价 */ by?: number; min?: number }
  | { k: "vote"; p: -1; kind: "mayor" | "tax" | "gift"; got: Record<number, number> } | { k: "fund"; p: -1; got: Record<number, number> } | /** 慈善晚会：秘密捐多少 */ { k: "gala"; p: -1; got: Record<number, number> }
  | { k: "horse"; p: -1; odds: number[]; got: Record<number, [number, number]> };
type Task = { t: "turn" } | { t: "step"; left: number } | { t: "land" } | { t: "end" } | { t: "pend"; pend: Pend };
export interface Ev { k: string; p?: number; text?: string; [x: string]: unknown }
export interface State {
  vehicleBought?: boolean;
  /** 股市：上一轮的收盘价、红黑卡还剩几轮（正是涨，负是跌）、这一轮客人付了多少、上一位老板、这一轮因为换老板跳过没有、股价为什么变。以前开的局没有，用到时补上 */ mkt?: { base: number[]; trend: number[]; biz: number[]; boss: number[]; jump: boolean[]; why: string[]; /** 这一轮各公司名下的街净盖了几层 */ work?: number[]; /** 这一轮大家净买了几股 */ flow?: number[]; /** 每家这一轮的生意会赚多少，轮末才公布；联机时没资格知道的是 null */ next?: (number | null)[]; /** 这一轮停在公司、打听到消息的人 */ heard?: number[][] }; /** 预告过的公共事件：第几轮结束时来、落在哪条街或哪块地 */ soon?: { id: NewsId; at: number; street?: number; tile?: TileId } | null; /** 这一局来过的公共事件 */ told?: NewsId[]; /** 双十一还剩几轮 */ eleven?: number;
  n: number; map: number; mode: Mode; rounds: number; round: number; /** 从出手顺序的第几个开始，每轮都一样 */ first: number; /** 12-24 以前开的局每轮往后轮一个，没有这一项的照旧打完 */ fixed?: boolean; /** 出手顺序，没有就按座位 */ order?: number[]; idx: number; cur: number; seed: number; over: boolean;
  players: Player[]; props: Record<TileId, Prop>; blocks: Record<TileId, "block" | "mine">; gods: Record<TileId, GodId>; pets: Record<TileId, PetId>; npcs: Record<TileId, NpcId>; coins: Record<TileId, number>; chests: TileId[]; /** 礼物箱，里面是一张道具 */ gifts: TileId[]; /** 在外面走的恶人：替谁干活、在哪、走了几步 */ crooks: { id: CrookId; by: number; pos: TileId; n: number }[]; dest: TileId;
  /** 封掉的路：在 at 不能走 to */ closed: { at: TileId; to: TileId; left: number } | null; /** 临时近道 */ cut: { at: TileId; to: TileId; left: number } | null;
  allies: { a: number; b: number; left: number }[]; /** 地雷是谁放的，复仇卡用；老存档没有 */ laid?: Record<TileId, number>; debts: Debt[]; bounty: { on: number; by: number; n: number }[]; streak: { p: number; n: number }; mayor: number; cheap: number;
  price: number[]; hist: number[][]; /** 各公司攒着等分红的钱 */ profit: number[]; /** 土地公上次出现在第几轮，一个月最多来一次 */ tu: number; raise: Record<number, number>; seal: Record<number, number>; city: { mul: number; left: number }; sale: number;
  /** 每人用哪个人物，编号对应 LOOKS；老存档没有，就是第几个人用第几个 */ looks?: number[];
  pool: number; got: number; offered: boolean; asked: boolean; quota: number; steps: number; lastDice: number[]; todo: Task[]; pend: Pend | null; ev: Ev[]; minis: number; /** 这一局玩过的小游戏，没轮完一遍不重复 */ played: MiniId[]; awards: { p: number; name: string; text: string }[]; goals: number[];
  /** 每人的现金流水，进出都记；老存档没有 */ flow?: Flow[]; /** 每轮末各人的总资产，第一项是开局 */ wealth?: number[][]; /** 全场最大一笔租金 */ topRent?: { r: number; p: number; to: number; n: number; tile: TileId };
}
/** [第几轮, 多少钱, 为什么, 跟谁] */
export type FlowRow = [number, number, string, number];
export interface Flow { /** 总共几笔 */ n: number; /** 最近 KEEP 笔，按序号 */ log: Record<number, FlowRow>; /** 整局合计，进和出分开 */ in: Record<string, number>; out: Record<string, number> }
export type Action = { a: string; [x: string]: any };

const rnd = (s: State) => { s.seed = (s.seed + 0x6d2b79f5) | 0; let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <X>(s: State, l: readonly X[]): X => l[Math.floor(rnd(s) * l.length)];
const some = <X>(s: State, l: readonly X[], n: number): X[] => { const a = [...l]; return Array.from({ length: Math.min(n, a.length) }, () => a.splice(Math.floor(rnd(s) * a.length), 1)[0]); };
const round10 = (x: number) => Math.round(x / 10) * 10;
const ev = (s: State, k: string, o: Omit<Ev, "k"> = {}) => { s.ev.push({ k, ...o }); };
const stat = (P: Player, k: string, v = 1) => { P.stat[k] = (P.stat[k] ?? 0) + v; };

/* ---------- 查询 ---------- */
export const mapOf = (s: State): GameMap => MAPS[s.map];
export const alive = (s: State) => s.players.map((_, i) => i).filter((i) => !s.players[i].out);
export const streetsOf = (s: State) => mapOf(s).streets.map((i) => STREETS[i]);
export const teamOf = (s: State, p: number) => (s.mode.team ? s.mode.teams?.[p] ?? p % (s.n / 2) : p);
/** 出手顺序里第 k 个是哪个座位。 */
export const seatAt = (s: State, k: number) => s.order?.[k % s.n] ?? k % s.n;
/** 这一轮谁先走。 */
const lead = (s: State) => s.first + (s.fixed ? 0 : s.round);
/** 正在梦游。 */
export const asleep = (P: Player) => +P.sleep > 0 && +P.sleep < 3;
export const allied = (s: State, a: number, b: number) => teamOf(s, a) === teamOf(s, b) || s.allies.some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
export const lotValue = (s: State, t: TileId) => { const q = s.props[t]; return TILES[t].price * (1 + (q?.type === "chain" ? 1 : q?.lv ?? 0) * RULES.upCost); };
/** 扣掉抵押欠款后的净值。 */
export const netValue = (s: State, t: TileId) => Math.max(0, lotValue(s, t) - (s.props[t]?.mort?.due ?? 0));
export const owned = (s: State, p: number) => Object.keys(s.props).filter((t) => s.props[t].owner === p);
export const worth = (s: State, p: number) => { const P = s.players[p]; if (P.out) return 0; return Math.round(P.cash + P.dep - P.loan + owned(s, p).reduce((a, t) => a + netValue(s, t), 0) + P.stocks.reduce((a, n, i) => a + n * s.price[i], 0) + s.debts.reduce((a, d) => a + (d.to === p ? d.due : d.from === p ? -d.due : 0), 0)); };
/** 排名用的分数：组队时算全队。 */
export const standing = (s: State, p: number) => (s.mode.team ? s.players.reduce((a, _, i) => a + (teamOf(s, i) === teamOf(s, p) ? worth(s, i) : 0), 0) : worth(s, p));
export const hasSet = (s: State, street: number, p: number) => STREETS[street].tiles.every((t) => s.props[t]?.owner === p);
/** 股份进出：买进把花的钱记上，卖出按比例减，买入价不变。 */
function shares(P: Player, c: number, n: number, cost: number) { const was = P.stocks[c]; P.stocks[c] += n; if (P.paid) P.paid[c] = n > 0 ? P.paid[c] + cost : was ? P.paid[c] * P.stocks[c] / was : 0; }
/** 平均买入价；没有股份或者是老存档就没有。 */
export const paidPrice = (P: Player, c: number) => (P.paid && P.stocks[c] ? P.paid[c] / P.stocks[c] : null);
/** 老板：股份比谁都多的人，并列就没有。 */
export const chairman = (s: State, c: number) => { let b = -1, m = 0; s.players.forEach((P, i) => { if (P.stocks[c] > m) { m = P.stocks[c]; b = i; } else if (P.stocks[c] === m) b = -1; }); return b; };
export const upCost = (s: State, t: TileId, p: number) => { const P = s.players[p]; return round10(TILES[t].price * RULES.upCost * (P.coupon ? 0.7 : 1) * (s.cheap ? 0.7 : 1)); };
/** 一次盖 n 层要多少钱。 */
export const buildCost = (s: State, t: TileId, p: number, n: number) => upCost(s, t, p) * n;
/** 福神买地：小福神半价，大福神不要钱。 */
const fuBuy = (P: Player) => (P.god?.id === "fu" ? 0.5 : P.god?.id === "fu2" ? 0 : 1);
export const buyCost = (s: State, t: TileId, p: number) => round10(TILES[t].price * fuBuy(s.players[p]) * (s.players[p].coupon ? 0.7 : 1));
export const chains = (s: State, p: number) => owned(s, p).filter((t) => s.props[t].type === "chain" && !s.props[t].mort).length;
export const chainRent = (n: number) => RULES.chain[Math.min(n, RULES.chain.length - 1)];
/** 最后几轮租金加两成；破产局后段租金一直往上涨，逼着分胜负。 */
export const timeMul = (s: State) => (s.mode.knock ? 1 + 0.05 * Math.max(0, s.round - 16) : s.round >= s.rounds - RULES.endRounds ? RULES.endRent : 1);
const rentCap = (s: State) => RULES.rentCap * (s.mode.knock ? timeMul(s) : 1);
/** 在这块地停下要付多少（没算神仙和道具）。同一条街上房主的地加在一起收，连锁店按全图间数收。 */
export function rentOf(s: State, t: TileId, steps = 4): number {
  const q = s.props[t]; if (!q || q.mort) return 0; const T = TILES[t]; let x: number;
  if (T.kind === "big") {
    if (q.type === "park") return 0;
    x = q.type === "gas" ? 90 * q.lv * steps : T.price * RULES.curve[q.lv] * (q.type === "mall" ? 0.5 : q.type === "hotel" ? RULES.hotel.rate : q.type === "lab" ? 0.3 : 1);
  } else {
    if (s.seal[T.street]) return 0;
    x = q.type === "chain" ? chainRent(chains(s, q.owner)) : STREETS[T.street].tiles.reduce((a, o) => { const r = s.props[o]; return a + (r?.owner === q.owner && !r.mort ? T.price * RULES.curve[r.type === "chain" ? 0 : r.lv] : 0); }, 0);
    if (s.raise[T.street]) x *= RULES.raise;
  }
  if (s.eleven && (q.type === "mall" || q.type === "chain")) x *= 2;
  return Math.min(rentCap(s), round10(x * s.city.mul * timeMul(s)));
}
/** 每次到银行收的营业额。公园、研究所和抵押中的地不算。 */
export const income = (s: State, p: number) => Math.min(RULES.tradeCap, round10(mapOf(s).loop[s.players[p].via] * owned(s, p).reduce((a, t) => { const q = s.props[t]; return q.mort || q.type === "park" || q.type === "lab" ? a : a + TILES[t].price * (RULES.trade + RULES.tradeUp * (q.type === "chain" ? 1 : q.lv)); }, 0)));
/** 衰神附身，不能买地和加盖。 */
export const cursed = (P: Player) => P.god?.id === "shuai" || P.god?.id === "shuai2";
export const canBuild = (s: State, p: number, t: TileId) => { const q = s.props[t]; return !!q && q.owner === p && !q.mort && q.type !== "chain" && q.type !== "park" && q.lv < RULES.maxLevel && !cursed(s.players[p]); };
/** 改建卡能不能用在脚下：自己有楼的地，或者别人的商场、酒店。 */
export const canRemodel = (s: State, p: number) => { const t = s.players[p].pos, q = s.props[t]; return !!q && !q.mort && (q.owner === p ? (TILES[t].kind === "big" ? !!q.type : q.type === "chain" || q.lv > 0) : q.type === "mall" || q.type === "hotel"); };
/** 拍卖卡能不能用在脚下：别人有楼的地，而且场上还有人能出价。 */
export const canHammer = (s: State, p: number) => { const q = s.props[s.players[p].pos]; return !!q && q.owner !== p && !q.mort && (q.lv > 0 || q.type === "chain") && alive(s).some((i) => i !== p && !s.players[i].stuck); };
/** 建设公司能加盖的地 */
export const siteLots = (s: State, p: number) => owned(s, p).filter((t) => canBuild(s, p, t));
/** 空的大地块第一次盖，要先选盖什么。 */
export const needType = (s: State, t: TileId) => TILES[t].kind === "big" && !s.props[t].type;
const badType = (s: State, t: TileId, type: unknown) => needType(s, t) && (!BIG[type as BigType] || type === "park");
/** 从这一格能往哪走。封路和近道都算进去。 */
export function nextOf(s: State, t: TileId, back = false): TileId[] {
  if (back) return TILES[t].prev; let l = TILES[t].next;
  if (s.closed?.at === t) l = l.filter((x) => x !== s.closed!.to); if (s.cut?.at === t) l = [...l, s.cut.to]; return l;
}
/** 机器娃娃能清的格子：前方 10 格里的路障、地雷、怪人和还没附身的神仙，好坏都清，照《大富翁4》。 */
/** 前后各够得到几格 */
export const reachOf = (P: Player, id: CardId) => ((P.role === "cowboy" && id === "block") || (P.role === "slugger" && (id === "mine" || id === "missile")) ? 2 : 1) * RULES.reach;
/** 路障、地雷、飞弹能用在哪些格子：前后都行，照《大富翁4》（看得见的路都能放）。专精的角色够得更远。银行不能放。 */
export function inReach(s: State, p: number, id: CardId): TileId[] {
  const P = s.players[p], n = reachOf(P, id);
  return [...new Set([...ahead(P.pos, n, s), ...ahead(P.pos, n, s, true)])].filter((t) => t !== P.pos && t !== mapOf(s).start && (id === "missile" || !s.blocks[t]));
}
export const sweepable = (s: State, p: number) => ahead(s.players[p].pos, 10, s).filter((t) => s.blocks[t] || s.npcs[t] || s.gods[t]);
/** 从某格往前（back 是往后）走 1 到 max 步能到的格子，每条路都算。 */
export function ahead(from: TileId, max: number, s?: State, back = false): TileId[] { const out = new Set<TileId>(); let f = [from]; for (let i = 0; i < max; i++) { f = [...new Set(f.flatMap((t) => (s ? nextOf(s, t, back) : TILES[t].next)))]; f.forEach((t) => out.add(t)); } return [...out]; }
// 随身店比地图店贵。单程车只改变本次骰子的候选点数，不改变玩家原有车辆。
export const VEHICLES = [
  { id: "bike", name: "折叠单车", cost: 14, faces: [1, 2, 3], car: 0 },
  { id: "bus", name: "快线巴士", cost: 26, faces: [4, 5, 6], car: 0 },
  { id: "spring", name: "弹跳车", cost: 22, faces: [2, 4, 6], car: 0 },
  { id: "moto", name: CARD.moto.name, cost: CARD.moto.cost + 80, faces: [], car: 2 },
  { id: "car", name: CARD.car.name, cost: CARD.car.cost + 90, faces: [], car: 3 },
];
export function vehicleError(s: State, p: number, v: typeof VEHICLES[number]) {
  if (!s.mode.garage) return "载具商店未开启";
  if (s.over || s.cur !== p || s.pend?.k !== "act" || s.pend.p !== p) return "请在自己掷骰前购买";
  const P = s.players[p];
  if (s.vehicleBought) return "本回合已购买";
  if (P.stay || P.turtle) return "停留或龟速时不能购车";
  if (v.car && P.car >= v.car) return "已有同级或更好的车";
  if (P.pt < v.cost) return "点券不足";
  return null;
}
export const maxDice = (P: Player) => (P.car || 1);
export const handCap = (_: Player) => RULES.hand;
export const leader = (s: State) => s.players.map((_, i) => i).sort((a, b) => (s.players[a].out && s.players[b].out ? s.players[b].out - s.players[a].out : 0) || +!!s.players[a].out - +!!s.players[b].out || standing(s, b) - standing(s, a) || worth(s, b) - worth(s, a));
/** 这一轮的出手先后，不算出局的人。 */
export const turnOrder = (s: State) => s.players.map((_, k) => seatAt(s, lead(s) + k)).filter((p) => !s.players[p].out);
/** 总资产名次，组队时是队伍的名次；一样多就并列，全场都一样时没有名次（0）。 */
export function place(s: State, p: number): number {
  const v = (i: number) => (s.players[i].out && !s.mode.team ? s.players[i].out - 1e15 : standing(s, i)), all = s.players.map((_, i) => v(i)); if (all.every((x) => x === all[0])) return 0;
  return 1 + new Set(s.players.map((_, i) => i).filter((i) => all[i] > all[p]).map((i) => teamOf(s, i))).size;
}
/** 活着的人里的名次。 */
export const ranks = (s: State) => leader(s).filter((p) => !s.players[p].out);
/** 现在在等谁操作。 */
export function waiting(s: State): number[] {
  const d = s.pend; if (!d || s.over) return []; if (d.p >= 0) return [d.p]; const l = alive(s);
  if (d.k === "mini") return l.filter((p) => (d.who.includes(p) ? !(p in d.got) : !(p in d.bets))); if (d.k === "auction") return l.filter((p) => p !== d.by && !s.players[p].stuck && !(p in d.got));
  return l.filter((p) => !(p in (d as { got: object }).got));
}
/** 能不能用绝境挑战：后半局、排最后、整局一次。 */
export const canLast = (s: State, p: number) => s.n > 2 && !s.mode.team && !s.players[p].last && s.round >= s.rounds / 2 && ranks(s).at(-1) === p && !s.got;

/* ---------- 钱 ---------- */
const KEEP = 80;
/** 现金只从这里进出，账单才不会漏。 */
function coin(s: State, p: number, n: number, why: string, who = -1) {
  n = Math.round(n); s.players[p].cash += n; if (!n) return; const f = (s.flow ??= [])[p] ??= { n: 0, log: {}, in: {}, out: {} }, sum = n > 0 ? f.in : f.out;
  f.log[++f.n] = [s.round, n, why, who]; delete f.log[f.n - KEEP]; sum[why] = (sum[why] ?? 0) + Math.abs(n);
}
function gain(s: State, p: number, n: number, why: string, who = -1) { if (s.players[p].out) return; coin(s, p, Math.round(n), why, who); stat(s.players[p], why, Math.round(n)); }
export function sellLot(s: State, p: number, t: TileId) { const v = Math.max(0, round10(lotValue(s, t) * RULES.sellBack - (s.props[t].mort?.due ?? 0))); coin(s, p, v, "sell"); delete s.props[t]; ev(s, "sell", { p, tile: t, n: v, text: `卖掉${TILES[t].name}，换回 ${v} 元` }); }
function mortgage(s: State, p: number, t: TileId) { const v = lotValue(s, t), got = round10(v * RULES.mortgage); s.props[t].mort = { due: round10(v * RULES.redeem), left: RULES.mortRounds }; delete s.props[t].guest; coin(s, p, got, "mort"); ev(s, "mort", { p, tile: t, n: got, text: `抵押${TILES[t].name}，拿到 ${got} 元，${RULES.mortRounds} 轮内可以赎回` }); }
/** 付钱：先现金，再存款（多扣一成手续费），再卖股票，再抵押，再卖地。还不够就清零领救济；破产局则出局。 */
function pay(s: State, p: number, n: number, to: number | "pool" | null, why: string): number {
  const P = s.players[p]; if (P.out) return 0; n = Math.round(n);
  if (P.cash < n && P.dep > 0) { const need = n - P.cash, take = Math.min(P.dep, Math.ceil(need * (1 + RULES.feeFromDeposit))); P.dep -= take; coin(s, p, Math.floor(take / (1 + RULES.feeFromDeposit)), "bank"); }
  for (let c = 0; c < 5 && P.cash < n; c++) if (P.stocks[c] && halted(s, c) >= 0) { const k = Math.min(P.stocks[c], Math.ceil((n - P.cash) / s.price[c])); shares(P, c, -k, 0); coin(s, p, Math.round(k * s.price[c]), "stock"); ev(s, "note", { p, text: `现金不够，卖出${COMPANIES[c]} ${k} 股` }); newBoss(s, c); }
  const cheap = (f: (t: TileId) => boolean) => owned(s, p).filter(f).sort((a, b) => lotValue(s, a) - lotValue(s, b))[0];
  while (P.cash < n) { const t = cheap((t) => !s.props[t].mort); if (!t) break; mortgage(s, p, t); stat(P, "forced"); }
  while (P.cash < n) { const t = cheap(() => true); if (!t) break; sellLot(s, p, t); }
  const paid = Math.max(0, Math.min(n, P.cash)); coin(s, p, -paid, why, typeof to === "number" ? to : -1); stat(P, "-" + why, paid);
  if (to === "pool") s.pool += paid; else if (to !== null) gain(s, to, paid, why, p);
  if (paid > 0 && (why === "rent" || why === "tax" || why === "event" || why === "god")) P.regret = { text: `退回 ${Math.min(1200, paid)} 元`, cash: Math.min(1200, paid) };
  if (paid < n) {
    if (s.mode.knock) goOut(s, p); else { coin(s, p, RULES.relief, "relief"); P.broke++; P.loan = 0; ev(s, "broke", { p, text: `付不起，剩下的一笔勾销，领 ${RULES.relief} 元重新来过` }); }
  }
  return paid;
}
function goOut(s: State, p: number) {
  const P = s.players[p]; for (const t of owned(s, p)) delete s.props[t]; P.out = s.n - alive(s).length + 1; coin(s, p, -P.cash, "broke"); P.dep = P.loan = P.pt = P.bomb = 0; P.cards = []; P.stocks = [0, 0, 0, 0, 0]; P.paid = [0, 0, 0, 0, 0]; P.god = P.pet = null; P.lotto = []; for (let c = 0; c < 5; c++) newBoss(s, c);
  s.debts = s.debts.filter((d) => d.from !== p && d.to !== p); s.allies = s.allies.filter((a) => a.a !== p && a.b !== p); s.crooks = s.crooks.filter((c) => c.by !== p); s.bounty = s.bounty.filter((b) => b.on !== p && b.by !== p); for (const q of Object.values(s.props)) if (q.guest?.p === p) delete q.guest;
  ev(s, "out", { p, text: "付不起，破产出局，地都变回无主" });
}
function addCard(s: State, p: number, id?: CardId) { const P = s.players[p]; if (P.out) return; if (P.cards.length >= handCap(P)) { P.pt += 15; ev(s, "note", { p, text: "道具满了，换成 15 点券" }); return; } const c = id ?? pick(s, FREE).id; P.cards.push(c); ev(s, "card", { p, card: c, text: `得到${CARD[c].name}` }); }
/** 穷神衰神近不了身的人 */
const immune = (P: Player, id: GodId) => P.role === "wilful" && /^(qiong|shuai)/.test(id);
/** 有些人不能被这张道具指定：返回为什么。 */
export function barred(s: State, p: number, id: CardId, to: number): string | null {
  const O = s.players[to], g = s.players[p].god; if (to === p || !O) return null;
  if (O.role === "rich" && O.god && (id === "rob" || id === "tax")) return "他有神仙附身，这张对他没用"; if (id === "send" && (O.role === "kid" || (!s.players[p].bomb && g && immune(O, g.id)))) return "神仙送不到他身上"; return null;
}
/** 神仙附身。fresh：刚来的才有见面礼，从别人那儿传来的没有。 */
function setGod(s: State, p: number, id: GodId, left = RULES.god, fresh = true) {
  const P = s.players[p]; if (immune(P, id)) { ev(s, "note", { p, text: `${GOD[id].name}近不了身` }); return; } if (fresh) left = P.role === "kid" && /^(cai|fu)/.test(id) || P.role === "old" && id === "tu" ? left + 3 : P.role === "ninja" && (id === "tian" || id === "mo") ? left * 2 : P.role === "slugger" && GOD[id].good ? left + 1 : left; P.god = { id, left }; ev(s, "god", { p, god: id, text: `${GOD[id].name}附身，${GOD[id].text}，${left} 回合` }); if (P.role === "ninja") addCard(s, p, "doll"); if (!fresh) return;
  const small = 100 + Math.floor(rnd(s) * 21) * 10, large = 1000 + Math.floor(rnd(s) * 11) * 100, others = alive(s).filter((i) => i !== p), lose = (n: number) => { for (let i = 0; i < n && P.cards.length; i++) P.cards.splice(Math.floor(rnd(s) * P.cards.length), 1); ev(s, "note", { p, text: `丢了 ${n} 张道具` }); };
  if (id === "cai") { others.forEach((i) => pay(s, i, small, p, "god")); ev(s, "note", { p, text: `小财神帮忙，每人给他 ${small} 元` }); } else if (id === "cai2") { gain(s, p, large, "god"); ev(s, "note", { p, text: `大财神送来 ${large} 元` }); }
  else if (id === "qiong") { others.forEach((i) => pay(s, p, small, i, "god")); ev(s, "note", { p, text: `小穷神捣乱，给每人 ${small} 元` }); } else if (id === "qiong2") { pay(s, p, large, "pool", "god"); ev(s, "note", { p, text: `大穷神捣乱，丢了 ${large} 元` }); }
  else if (id === "fu" || id === "fu2") for (let i = id === "fu" ? 1 : 2; i > 0; i--) addCard(s, p); else if (id === "shuai" && P.cards.length) lose(1); else if (id === "shuai2" && P.cards.length) lose(Math.ceil(P.cards.length / 2));
}
function setPet(s: State, p: number, id: PetId, n = 0) { s.players[p].pet = { id, n }; ev(s, "pet", { p, pet: id, text: `${PET[id].name}跟上来了，${PET[id].text}` }); }
/** 请神和奇遇请来的好神仙，土地公太厉害，只能在路上碰。 */
const goods = GODS.filter((g) => g.good && g.id !== "tu").map((g) => g.id), bads = GODS.filter((g) => !g.good).map((g) => g.id);
/** 拆楼。连锁店被拆就变回空地。 */
function hitLot(s: State, t: TileId, k = 1): boolean {
  const q = s.props[t]; if (!q || (!q.lv && q.type !== "chain")) return false; worked(s, t, q.type === "chain" ? -1 : -Math.min(k, q.lv)); if (q.type === "chain") delete q.type; else q.lv = Math.max(0, q.lv - k);
  s.players[q.owner].regret = { text: `${TILES[t].name}补回一层楼`, tile: t }; ev(s, "wreck", { p: q.owner, tile: t, text: `的${TILES[t].name}少了${k > 1 ? "两" : "一"}层` }); return true;
}
function raiseLot(s: State, t: TileId, type?: BigType): boolean { const q = s.props[t]; if (q && !q.mort && type && needType(s, t)) q.type = type; if (!q || q.mort || q.type === "chain" || q.type === "park" || q.lv >= RULES.maxLevel || (TILES[t].kind === "big" && !q.type)) return false; q.lv++; worked(s, t, 1); return true; }
/** 送医院或监狱。免罪卡自动抵消；命运里的倒霉事，福神和天使能躲，恶魔和衰神停两倍。 */
function sendTo(s: State, p: number, to: "hosp" | "jail", days: number = RULES.days.hosp, fate = false, why = ""): boolean {
  const P = s.players[p]; if (P.out) return false; const g = P.god?.id; if (fate && (g === "fu" || g === "fu2" || g === "tian")) { ev(s, "shield", { p, text: `${GOD[g].name}保佑，躲过去了` }); return false; }
  const i = P.cards.indexOf("pardon"); if (i >= 0) { P.cards.splice(i, 1); ev(s, "shield", { p, text: "免罪卡抵消了" }); return false; } if (fate && (g === "mo" || cursed(P))) days *= 2;
  P.pos = mapOf(s)[to]; P.where = to; P.stuck = Math.max(P.stuck, days); P.why = why; P.back = P.stay = false; if (to === "hosp") P.car = 0; stat(P, to); ev(s, "jump", { p, tile: P.pos, text: `${to === "hosp" ? "被送进医院" : "被关进监狱"}，停 ${days} 回合，这段时间不能收租` }); return true;
}
/** 道具坑到人、或收到租，领走这个人头上的赏金。 */
function claim(s: State, by: number, on: number) { for (const b of s.bounty.filter((b) => b.on === on && b.by !== by && by !== on && !(s.mode.team && teamOf(s, by) === teamOf(s, on)))) { gain(s, by, b.n, "bounty"); ev(s, "bounty", { p: by, n: b.n, text: `领走 ${b.n} 元赏金` }); s.bounty.splice(s.bounty.indexOf(b), 1); } }
function wage(s: State, p: number) {
  const P = s.players[p], w = RULES.wage[P.via]; let labs = 0;
  for (const t of owned(s, p)) if (s.props[t].type === "lab" && !s.props[t].mort) labs += Math.floor(s.props[t].lv / 2);
  const biz = Math.round(income(s, p) / (s.mode.knock ? timeMul(s) : 1)); gain(s, p, w, "wage"); gain(s, p, biz, "biz"); P.via = "big"; P.since = 0; stat(P, "laps");
  if (P.pet?.id === "slime" && P.pet.n) { gain(s, p, P.pet.n, "pet"); ev(s, "note", { p, text: `史莱姆换成 ${P.pet.n} 元` }); P.pet.n = 0; }
  if (s.round >= 3 && ranks(s).at(-1) === p) { gain(s, p, RULES.aid, "aid"); P.pt += RULES.aidPt; ev(s, "note", { p, text: `目前最后一名，多领 ${RULES.aid} 元和 ${RULES.aidPt} 点券` }); }
  if (P.loan) pay(s, p, round10(P.loan * RULES.loanRate), null, "loan");
  ev(s, "wage", { p, n: w + biz, text: `到银行，领工资 ${w} 元、营业额 ${biz} 元` });
  for (let i = 0; i < labs; i++) addCard(s, p, pick(s, LAB));
  return w;
}
/* ---------- 股市 ---------- */
/** 这块地的楼归哪家公司管：街上的看街，大地块看盖了什么。没有就是 -1。 */
export const firmOf = (s: State, t: TileId) => (TILES[t].street >= 0 ? STREETS[TILES[t].street].co : { mall: 0, gas: 1, hotel: 3, lab: 4, park: -1, chain: -1 }[s.props[t]?.type ?? "park"]);
/** 盖楼拆楼记下来，轮末算进股价。 */
function worked(s: State, t: TileId, n: number) { const c = firmOf(s, t), m = market(s); if (c >= 0) (m.work ??= [0, 0, 0, 0, 0])[c] += n; }
const market = (s: State) => (s.mkt ??= { base: [...s.price], trend: [0, 0, 0, 0, 0], biz: [0, 0, 0, 0, 0], boss: [0, 1, 2, 3, 4].map((c) => chairman(s, c)), jump: [false, false, false, false, false], why: ["", "", "", "", ""] });
const edge = (s: State, c: number, up: number) => Math.round((s.mkt?.base[c] ?? s.price[c]) * (1 + up * RULES.stock.limit) * 10) / 10;
/** 1 是涨停，不能买；-1 是跌停，不能卖。 */
export const halted = (s: State, c: number) => (!s.mkt ? 0 : s.mkt.trend[c] ? Math.sign(s.mkt.trend[c]) : s.price[c] >= edge(s, c, 1) ? 1 : s.price[c] <= edge(s, c, -1) ? -1 : 0);
/** 股价动一下：一轮最多涨跌 RULES.stock.limit；红卡、黑卡还管着的时候停在涨停、跌停价不动。 */
function move(s: State, c: number, r: number) { const m = market(s); if (m.trend[c]) r = Math.sign(m.trend[c]); s.price[c] = Math.max(RULES.stock.min, Math.min(RULES.stock.max, edge(s, c, 1), Math.max(edge(s, c, -1), Math.round(s.price[c] * (1 + r) * 10) / 10))); }
/** 每家公司这一轮的生意提前定好，轮末公布。 */
const plan = (s: State) => { const m = market(s); return (m.next ??= [0, 1, 2, 3, 4].map(() => round10((rnd(s) - 0.5) * 2 * RULES.stock.trade))); };
/** 内幕消息：老板，和这一轮停在这家公司的人，能提前知道它这一轮会赚多少。别人是 null。 */
export const inside = (s: State, p: number, c: number): number | null => (p >= 0 && (chairman(s, c) === p || s.mkt?.heard?.[c].includes(p)) ? (s.mkt?.next?.[c] ?? null) : null);
/** 红卡、黑卡：这一轮和后面两轮连着涨停或跌停。 */
function fix(s: State, c: number, up: number) { market(s).trend[c] = up * RULES.stock.card; move(s, c, 0); }
/** 股份变了就看看是不是换了老板；从别人手里抢来的，股价跟着跳一下，一家一轮最多一次。 */
function newBoss(s: State, c: number) {
  const m = market(s), b = chairman(s, c), old = m.boss[c]; if (b >= 0) plan(s); if (b < 0 || b === old) return; m.boss[c] = b;
  if (old < 0) { ev(s, "note", { p: b, text: `当上${COMPANIES[c]}老板` }); return; }
  const was = s.price[c]; if (!m.jump[c]) { m.jump[c] = true; move(s, c, RULES.stock.boss); } ev(s, "boss", { p: b, co: c, old, text: `从P${old}手里抢下${COMPANIES[c]}，当上老板${s.price[c] > was ? "，股价跟着涨" : ""}` });
}
/** 轮末：每家公司自己做一轮生意，加上客人付的钱和大盘，定出新股价，再报一次行情。 */
function trade(s: State) {
  const m = market(s), S = RULES.stock, tide = (rnd(s) - 0.5) * 2 * S.tide, work = (m.work ??= [0, 0, 0, 0, 0]), flow = (m.flow ??= [0, 0, 0, 0, 0]), next = plan(s);
  for (let c = 0; c < 5; c++) {
    const own = next[c] ?? 0, push = Math.max(-S.flowMax, Math.min(S.flowMax, flow[c] * S.flow)), all = own + m.biz[c]; s.profit[c] += own; m.base[c] = s.price[c]; m.trend[c] -= Math.sign(m.trend[c]);
    move(s, c, (own / S.trade) * S.sway[c] + push + Math.min(S.guest[0], m.biz[c] / S.guest[1]) + Math.max(-S.workMax, Math.min(S.workMax, work[c] * S.work)) + tide - ((s.price[c] - S.start) / S.start) * S.back);
    m.why[c] = m.trend[c] ? `${m.trend[c] > 0 ? "红卡" : "黑卡"}还管 ${Math.abs(m.trend[c])} 轮` : work[c] && (s.price[c] - m.base[c]) * work[c] > 0 ? `名下的街${work[c] > 0 ? "盖" : "拆"}了 ${Math.abs(work[c])} 层楼` : Math.abs(push) >= 0.03 && (s.price[c] - m.base[c]) * push > 0 ? (push > 0 ? "大家抢着买" : "有人大笔卖出") : (s.price[c] - m.base[c]) * all > 0 ? `上一轮${all > 0 ? "赚" : "亏"}了 ${Math.abs(all)} 元${all > 0 && m.biz[c] > all / 2 ? `，${GUESTS[c]}` : ""}` : s.price[c] === m.base[c] ? "" : s.price[c] > m.base[c] ? (m.base[c] < S.start && tide < 0.01 ? "价低有人买" : "大盘跟着涨") : m.base[c] > S.start && tide > -0.01 ? "价高有人卖" : "大盘跟着跌";
  }
  m.biz.fill(0); m.jump.fill(false); work.fill(0); flow.fill(0); m.next = undefined; m.heard = undefined; plan(s);
}
export const change = (s: State, c: number) => (s.mkt ? (s.price[c] / s.mkt.base[c] - 1) * 100 : 0);
function report(s: State) {
  const m = market(s), l = [0, 1, 2, 3, 4].sort((a, b) => change(s, b) - change(s, a)), say = (c: number, w: string) => `${COMPANIES[c]}${w}${halted(s, c) ? "停" : ` ${Math.abs(change(s, c)).toFixed(0)}%`}（${m.why[c]}）`;
  const t = [...(change(s, l[0]) >= 0.5 ? [say(l[0], "涨")] : []), ...(change(s, l[4]) <= -0.5 ? [say(l[4], "跌")] : [])]; ev(s, "market", { up: l[0], down: l[4], text: `行情：${t.join("；") || "几家都没怎么动"}` });
}
/** 命运里的钱，身上有神仙会变：财神和天使帮忙，恶魔、穷神、衰神添乱。 */
const LUCK: Partial<Record<GodId, [number, number]>> = { cai: [2, 0.5], cai2: [2, 0], tian: [2, 0], mo: [0, 2], qiong: [0.5, 2], qiong2: [0, 2], shuai: [0, 2], shuai2: [0, 2] };
function fx(s: State, p: number, f: Fx, fate = false) {
  const g = fate && f.cash && LUCK[s.players[p].god?.id as GodId]; if (g) f = { ...f, cash: f.cash! * g[f.cash! > 0 ? 0 : 1] };
  const P = s.players[p], mine = owned(s, p);
  if (f.cash) f.cash > 0 ? gain(s, p, f.cash, "event") : pay(s, p, -f.cash, "pool", "event");
  if (f.pt) P.pt = Math.max(0, P.pt + f.pt);
  if (f.dep) P.dep += f.dep;
  for (let i = 0; i < (f.card ?? 0); i++) addCard(s, p);
  if (f.god) setGod(s, p, pick(s, f.god === "good" ? goods : bads));
  if (f.stuck) sendTo(s, p, "hosp", f.stuck, fate, fate ? "抽到倒霉的命运" : "选了要住院的机遇");
  if (f.build) { const l = mine.filter((t) => canBuild(s, p, t) && (TILES[t].kind === "lot" || s.props[t].type)).sort((a, b) => TILES[b].price - TILES[a].price); if (l[0]) { s.props[l[0]].lv++; ev(s, "build", { p, tile: l[0], text: `${TILES[l[0]].name}加盖到 ${s.props[l[0]].lv} 层` }); } else gain(s, p, 300, "event"); }
  if (f.wreck) { const l = mine.filter((t) => s.props[t].lv > 0); if (l.length) hitLot(s, pick(s, l)); }
  if (f.perLot) gain(s, p, Math.min(1000, f.perLot * mine.length), "event");
  if (f.perLevel) pay(s, p, Math.min(1200, -f.perLevel * mine.reduce((a, t) => a + s.props[t].lv, 0)), "pool", "event");
  if (f.fromEach) alive(s).forEach((i) => i !== p && pay(s, i, f.fromEach!, p, "event"));
  if (f.toEach) alive(s).forEach((i) => i !== p && pay(s, p, f.toEach!, i, "event"));
  if (f.loseCard && P.cards.length) { const c = P.cards.splice(Math.floor(rnd(s) * P.cards.length), 1)[0]; ev(s, "note", { p, text: `丢了${CARD[c].name}` }); }
  if (f.stock) { const c = Math.floor(rnd(s) * 5); const k = Math.min(f.stock, freeShares(s, c)); shares(P, c, k, k * s.price[c]); ev(s, "note", { p, text: `拿到${COMPANIES[c]} ${k} 股` }); newBoss(s, c); }
  if (f.toBank && !P.out) { P.pos = mapOf(s).start; ev(s, "jump", { p, tile: P.pos, text: "直接到银行" }); s.todo.push({ t: "pend", pend: { k: "bank", p, wage: wage(s, p) } }); }
}
export const freeShares = (s: State, c: number) => RULES.stock.float - s.players.reduce((a, P) => a + P.stocks[c], 0);

/* ---------- 开局 ---------- */
export function create(n: number, seed: number, opt: { rounds?: number; map?: number; mode?: Mode; /** 每人选的人物，没选的随机分剩下的 */ looks?: (number | undefined)[]; /** 直接指定技能，测试用 */ roles?: RoleId[]; /** 谁先走，没给就随机 */ first?: number } = {}): State {
  const mode = opt.mode ?? {}, M = MAPS[opt.map ?? 0]; if (mode.team && (n < 4 || n % 2)) mode.team = false;
  const teams = mode.team ? mode.teams : undefined, h = n / 2; if (teams && (teams.length !== n || Array.from({ length: h }, (_, t) => teams.filter((x) => x === t).length).some((c) => c !== 2))) throw Error("分队不对");
  const rounds = opt.rounds ?? (mode.knock ? RULES.knockMax : mode.goal ? 65 : Math.round(ROUNDS[n] * (mode.len === "long" ? 1.5 : 1)));
  const s: State = {
    n, map: M.id, mode, rounds: mode.len === "short" && !opt.rounds ? SHORT : rounds, round: 0, /* 随机定谁先走：先走后走本来就有差别，写死第一个人不公平 */ first: opt.first ?? ((Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 8) % n), fixed: true, idx: 0, cur: 0, seed, over: false, props: {}, blocks: {}, gods: {}, pets: {}, npcs: {}, coins: {}, chests: [], gifts: [], crooks: [], dest: M.start, closed: null, cut: null,
    allies: [], debts: [], bounty: [], streak: { p: -1, n: 0 }, mayor: -1, cheap: 0, price: Array(5).fill(RULES.stock.start), hist: [Array(5).fill(RULES.stock.start)], profit: Array(5).fill(0), tu: -99,
    raise: {}, seal: {}, city: { mul: 1, left: 0 }, sale: 0, pool: RULES.lotto.seed, got: 0, offered: false, asked: false, quota: 0, steps: 0, lastDice: [], todo: [], pend: null, ev: [], minis: 0, played: [], awards: [], goals: [],
    players: Array.from({ length: n }, () => ({ cash: mode.cash ?? RULES.cash, dep: 0, loan: 0, pt: RULES.pt, pos: M.start, cards: [], stocks: [0, 0, 0, 0, 0], paid: [0, 0, 0, 0, 0], god: null, pet: null, bomb: 0, car: 0, truck: 0, turtle: 0, stuck: 0, where: null, back: false, stay: false, sleep: 0, trap: false, coupon: false, via: "big" as const, since: 0, lotto: [], broke: 0, out: 0, task: null, goal: "", role: null, last: false, regret: null, stat: {} })),
  };
  if (teams) s.order = [0, 1].flatMap((k) => Array.from({ length: h }, (_, t) => teams.flatMap((x, p) => (x === t ? [p] : []))[k]));
  const goals = some(s, GOALS, n), want = opt.looks ?? [], left = some(s, LOOKS.map((_, i) => i), LOOKS.length).filter((i) => !want.includes(i)); if (new Set(want.filter((x) => x !== undefined)).size !== want.filter((x) => x !== undefined).length) throw Error("人物重复了");
  s.looks = s.players.map((_, p) => want[p] ?? left.shift()!);
  for (let p = 0; p < n; p++) {
    const P = s.players[p]; P.goal = goals[p].id; if (mode.roles) P.role = opt.roles?.[p] ?? LOOKS[s.looks[p]].role; P.cards = [...RULES.start]; if (P.role === "star") P.cards.push("remote");
  }
  scatter(s, 3); newDest(s); spawnGod(s); spawnGod(s); spawnPet(s); spawnNpc(s); s.chests = [spot(s)]; s.gifts = [spot(s)]; s.todo = [{ t: "turn" }]; mark(s); run(s); return s;
}
const empty = (s: State) => mapOf(s).tiles.filter((t) => t !== mapOf(s).start && !s.gods[t] && !s.pets[t] && !s.npcs[t] && !s.blocks[t] && !s.chests.includes(t) && !s.gifts.includes(t) && !s.crooks.some((c) => c.pos === t) && !s.players.some((P) => P.pos === t));
const spot = (s: State) => pick(s, empty(s));
function spawnGod(s: State) { if (Object.keys(s.gods).length >= 3) return; const g = pick(s, GODS.filter((g) => g.id !== "tu" || s.round - s.tu >= RULES.month)).id; if (g === "tu") s.tu = s.round; s.gods[spot(s)] = g; }
function spawnPet(s: State) { if (Object.keys(s.pets).length < 2) s.pets[spot(s)] = pick(s, PETS).id; }
function spawnNpc(s: State) { if (Object.keys(s.npcs).length < 3) s.npcs[spot(s)] = pick(s, NPCS).id; }
function scatter(s: State, k: number) { for (let i = 0; i < k; i++) { let t = pick(s, mapOf(s).tiles); for (let j = 0; j < 4; j++) { if (t !== mapOf(s).start) s.coins[t] = 5; t = pick(s, TILES[t].next); } } }
export const destPrize = (s: State, p = -1) => { const m = (s.round >= s.rounds - RULES.endRounds ? 2 : 1); return { cash: RULES.dest.cash * m, pt: RULES.dest.pt * m }; };
function newDest(s: State) { const l = empty(s).filter((t) => t !== s.dest); s.dest = pick(s, l); const D = destPrize(s); ev(s, "dest", { tile: s.dest, text: `新的目的地：${TILES[s.dest].name}，先到的人拿 ${D.cash} 元和 ${D.pt} 点券` }); }
function closeRoad(s: State) { const f = pick(s, mapOf(s).tiles.filter((t) => TILES[t].next.length > 1)), to = pick(s, TILES[f].next); s.closed = { at: f, to, left: 3 }; return `${TILES[f].name}路口`; }
function openCut(s: State) { const [at, to] = pick(s, mapOf(s).cuts); s.cut = { at, to, left: 4 }; return `${TILES[at].name}直通${TILES[to].name}`; }

/* ---------- 主循环 ---------- */
function run(s: State) {
  while (!s.pend && !s.over) {
    if (s.mode.knock && alive(s).length <= 1) { finish(s); return; }
    const t = s.todo.pop(); if (!t) { s.todo.push({ t: "end" }); continue; }
    if (t.t === "pend") { const d = t.pend, P = s.players[d.p]; /* 出局的人不用再决定；回合中被反弹进监狱，回合就此结束 */ if (P?.out || (d.k === "act" && P.stuck > 0)) continue; s.pend = d; if (!waiting(s).length) { s.pend = null; } }
    else if (t.t === "turn") turn(s); else if (t.t === "step") step(s, t.left); else if (t.t === "land") land(s); else endTurn(s);
  }
}
function turn(s: State) {
  s.cur = seatAt(s, lead(s) + s.idx); const p = s.cur, P = s.players[p]; if (s.mode.garage) s.vehicleBought = false; s.offered = s.asked = false; s.quota = 2; s.todo = [{ t: "end" }]; if (P.out) return;
  ev(s, "turn", { p, round: s.round });
  if (P.pet?.id === "cat") gain(s, p, 100, "pet"); if (P.pet?.id === "slime") P.pet.n = Math.min(1200, P.pet.n + 80);
  if (P.stuck > 0) { P.stuck--; stat(P, "skipped"); ev(s, "skip", { p, text: `跳过这回合：${P.why ? P.why + "，" : ""}${P.where === "jail" ? "在坐牢" : P.where === "trip" ? "在外面旅游" : P.where === "hotel" ? "在酒店住着" : "在住院"}，${P.stuck ? `还要跳过 ${P.stuck} 回合` : "下回合就能走"}` }); return; }
  P.where = null; if (asleep(P)) { ev(s, "skip", { p, text: "中了梦游卡，这回合自己乱走，不能操作" }); roll(s, p, 1 + Math.floor(rnd(s) * maxDice(P))); return; }
  s.pend = { k: "act", p };
}
function roll(s: State, p: number, k: number, faces?: number[]) {
  const P = s.players[p]; let n: number;
  if (P.stay) { P.stay = false; n = 0; s.lastDice = []; ev(s, "note", { p, text: "停留卡生效，在原地再停一次" }); s.steps = 0; s.todo.push({ t: "land" }); return; }
  if (P.turtle) { P.turtle--; n = 1; s.lastDice = [1]; ev(s, "note", { p, text: `乌龟卡生效，只走 1 步${P.turtle ? `，还有 ${P.turtle} 回合` : ""}` }); } else { s.lastDice = faces ? [faces[Math.floor(rnd(s) * faces.length)]] : Array.from({ length: k }, () => 1 + Math.floor(rnd(s) * 6)); n = s.lastDice.reduce((a, b) => a + b, 0); }
  s.steps = n; ev(s, "roll", { p, dice: s.lastDice, n, text: P.back ? "倒着走" : undefined }); s.todo.push({ t: "step", left: n });
}
function hold(s: State, p: number) { const P = s.players[p]; if (P.god && --P.god.left <= 0) { const g = GOD[P.god.id]; P.god = null; if (g.turn && Object.keys(s.gods).length < 4) { s.gods[spot(s)] = g.turn; ev(s, "note", { p, text: `${g.name}走了，变成${GOD[g.turn].name}落在路上` }); } else ev(s, "note", { p, text: `${g.name}走了` }); } if (P.truck > 0) P.truck--; P.back = false; P.sleep = Math.max(0, +P.sleep - 1); if (P.task) { checkTask(s, p); if (P.task && --P.task.left <= 0) { P.task = null; ev(s, "note", { p, text: "任务超时了" }); } } }
function checkTask(s: State, p: number) { const P = s.players[p], k = P.task; if (!k) return; const T = TASKS.find((x) => x.id === k.id)!; if ((P.stat[T.key] ?? 0) - k.base < T.n) return; P.task = null; gain(s, p, T.cash, "task"); P.pt += T.pt; stat(P, "tasks"); ev(s, "task", { p, text: `完成任务“${T.text}”，拿 ${T.cash} 元${T.pt ? `和 ${T.pt} 点券` : ""}` }); }
function endTurn(s: State) {
  if (!s.players[s.cur].out) hold(s, s.cur); for (const c of s.crooks.filter((c) => c.by === s.cur)) prowl(s, c); s.idx++;
  if (s.idx < s.n) { s.todo = [{ t: "turn" }]; return; }
  s.idx = 0; s.todo = [{ t: "turn" }]; const last = s.round + 1 >= s.rounds, no = s.round + 1;
  // 轮末：股价、期限、借款、投放
  trade(s);
  s.hist.push([...s.price]);
  for (const m of [s.raise, s.seal]) for (const k of Object.keys(m)) if (--m[+k] <= 0) delete m[+k];
  if (s.city.left && --s.city.left === 0) s.city.mul = 1; if (s.eleven) s.eleven--; if (s.sale) s.sale--; if (s.cheap) s.cheap--; if (s.closed && --s.closed.left <= 0) s.closed = null; if (s.cut && --s.cut.left <= 0) s.cut = null;
  s.allies = s.allies.filter((a) => --a.left > 0);
  for (const [t, q] of Object.entries(s.props)) { if (q.guest && --q.guest.left <= 0) delete q.guest; if (q.mort && --q.mort.left <= 0) { ev(s, "note", { p: q.owner, text: `没赎回${TILES[t].name}，归银行了` }); delete s.props[t]; } }
  for (const d of [...s.debts]) if (--d.left <= 0 || last) { if (!s.debts.includes(d)) continue; s.debts.splice(s.debts.indexOf(d), 1); const a = pay(s, d.from, d.due, d.to, "debt"); ev(s, "note", { p: d.from, text: `还给 P${d.to} ${a} 元` }); }
  wander(s); if (s.round % 2) spawnGod(s); if (s.round % 3 === 1) spawnPet(s); if (s.round % 3 === 0) spawnNpc(s); if (s.round % 3 === 2) scatter(s, 2); if (!s.gifts.length) s.gifts.push(spot(s)); if (no % RULES.month === 0 && !last && !s.chests.length) { s.chests.push(spot(s)); ev(s, "note", { text: `新的宝箱出现在${TILES[s.chests[0]].name}，里面有 ${RULES.chest} 点券` }); } s.pool += 100;
  const top = ranks(s)[0]; if (s.streak.p === top) s.streak.n++; else s.streak = { p: top, n: 1 };
  if (s.streak.n === 4 && !last && !s.mode.team && alive(s).length > 2) { s.streak.n = 0; s.bounty.push({ on: top, by: -1, n: RULES.bountyLead }); ev(s, "note", { p: top, text: `一直领先，被悬赏 ${RULES.bountyLead} 元：先用道具坑到他或收到他的租就能领` }); }
  if (no % RULES.month === 5) { drawLotto(s); dividend(s); } else if (last) dividend(s);
  if (no % RULES.month === 0) { const l = alive(s).filter((p) => !s.players[p].loan && s.players[p].dep > 0); for (const p of l) { const P = s.players[p], a = round10(P.dep * RULES.interest); P.dep += a; stat(P, "interest", a); } ev(s, "note", { text: l.length ? "月底结算，没有贷款的人存款多一成" : "月底结算，没人有存款利息" }); }
  if (!last) {
    // 定期大事错开放，一轮最多一件
    if (no % RULES.grand.every === 0) { const n = RULES.grand.cash; ev(s, "news", { title: "大奖赛", text: `大奖赛开始，奖金 ${n} 元，前三名分` }); startMini(s, "all", undefined, { grand: n }); }
    else if (s.soon && no >= s.soon.at) { const x = s.soon; s.soon = null; (s.told ??= []).push(x.id); news(s, undefined, x.id, x); }
    else if (no % RULES.mayorEvery === 0 && alive(s).length > 2) s.todo.push({ t: "pend", pend: { k: "vote", p: -1, kind: "mayor", got: {} } });
  }
  if (!last && !s.soon && showAt(no + 1) && no + 1 < s.rounds) foretell(s, no + 1);
  s.round++; s.got = 0;
  if (last || (s.mode.goal && standing(s, ranks(s)[0]) >= targetOf(s.mode))) { finish(s); return; } mark(s); ev(s, "round", { n: s.round + 1, text: `第 ${s.round + 1} 轮${s.round === s.rounds - RULES.endRounds ? `，最后 ${RULES.endRounds} 轮：${s.mode.knock ? "打完还没分出胜负，就比总资产" : "租金加两成"}，目的地奖励翻倍` : ""}` }); report(s);
}
/** 恶人在主人回合结束时走一颗骰子的步数。碰人、过银行、捡东西是路过就算；勒索和拿钱要停下才算。 */
function prowl(s: State, c: State["crooks"][number]) {
  const M = mapOf(s), C = CROOK[c.id], home = M[C.home], k = 1 + Math.floor(rnd(s) * 6), path: TileId[] = [], B = s.players[c.by], foe = (i: number) => i !== c.by && !s.players[i].out && !allied(s, i, c.by); const after: (() => void)[] = []; let gone = "";
  const say = (p: number, text: string, n?: number) => after.push(() => ev(s, "loot", { p: c.by, to: p, id: c.id, n, text: `的${C.name}${text}` }));
  for (let i = 0; i < k && !gone; i++) {
    const t = pick(s, nextOf(s, c.pos)); c.pos = t; c.n++; path.push(t);
    const b = s.blocks[t]; if (b) { delete s.blocks[t]; if (c.id === "sneak") { if (B.cards.length < handCap(B)) B.cards.push(b); say(c.by, `捡回${CARD[b].name}`); } else if (b === "mine") gone = "踩到地雷，被送走了"; else i = k; }
    if (c.id === "sneak") {
      let n = 0; if (s.coins[t]) { n += s.coins[t]; delete s.coins[t]; } if (s.chests.includes(t)) { n += RULES.chest; s.chests = s.chests.filter((x) => x !== t); } if (n) { B.pt += n; say(c.by, `捡回 ${n} 点券`); }
      if (s.gifts.includes(t)) { s.gifts = s.gifts.filter((x) => x !== t); const g = pick(s, TOOLS); if (B.cards.length < handCap(B)) B.cards.push(g); else B.pt += 15; say(c.by, `捡回${CARD[g].name}`); }
    }
    if (!gone) s.players.forEach((Q, i) => {
      if (Q.pos !== t || !foe(i)) return; if (c.id === "sneak" && Q.pt > 1) { const a = Math.floor(Q.pt / 2); Q.pt -= a; B.pt += a; say(i, `从 P${i} 身上偷走 ${a} 点券`); }
      if (c.id === "robber" && Q.cards.length && B.cards.length < handCap(B)) { const g = Q.cards.splice(Math.floor(rnd(s) * Q.cards.length), 1)[0]; B.cards.push(g); say(i, `从 P${i} 手里抢走一张道具`); }
    });
    if (!gone && c.id === "robber" && t === M.start) { let n = 0; s.players.forEach((Q, i) => { if (!foe(i)) return; const a = round10(Q.dep * RULES.crook.rob); Q.dep -= a; stat(Q, "-crook", a); n += a; }); if (n) { gain(s, c.by, n, "crook"); say(c.by, `在银行抢到 ${n} 元`, n); } }
    if (!gone && (t === home || c.n >= RULES.crook.steps)) gone = `回${C.home === "jail" ? "监狱" : "医院"}去了`;
  }
  const t = c.pos, q = s.props[t], f = FIRMS.findIndex((x) => x.kind === TILES[t].kind);
  if (!gone && q && foe(q.owner)) {
    if (c.id === "thug" && TILES[t].kind === "lot") { const o = q.owner, a = pay(s, o, round10(TILES[t].price * RULES.crook.thug), null, "crook"); say(o, `在${TILES[t].name}闹事，P${o} 损失 ${a} 元`); }
    if (c.id === "spy" && q.fee) { const o = q.owner, n = Math.min(rentCap(s), q.fee); q.fee = 0; const a = pay(s, o, n, c.by, "crook"); say(o, `从 P${o} 的${TILES[t].name}拿走 ${a} 元租金`, a); }
  }
  if (!gone && c.id === "spy" && f >= 0 && s.profit[f] > 0) { const a = s.profit[f]; s.profit[f] = 0; gain(s, c.by, a, "crook"); say(c.by, `从${COMPANIES[f]}拿走 ${a} 元利润`, a); }
  ev(s, "prowl", { p: c.by, id: c.id, path }); after.forEach((g) => g()); if (gone) { s.crooks = s.crooks.filter((x) => x !== c); ev(s, "bye", { p: c.by, id: c.id, text: `的${C.name}${gone}` }); }
}
/** 怪人每轮走 1 到 3 步。 */
function wander(s: State) { for (const [t, id] of Object.entries(s.npcs)) { let x = t; for (let k = 1 + Math.floor(rnd(s) * 3); k > 0; k--) x = pick(s, TILES[x].next); if (empty(s).includes(x)) { delete s.npcs[t]; s.npcs[x] = id; } } }
export function goalDone(s: State, p: number): boolean {
  const P = s.players[p], l = owned(s, p), n = (k: string) => P.stat[k] ?? 0;
  switch (P.goal) {
    case "set": return streetsOf(s).some((S) => hasSet(s, S.id, p)); case "lots": return l.length >= 9; case "tall": return l.filter((t) => s.props[t].lv >= 2).length >= 1; case "big": return l.filter((t) => TILES[t].kind === "big").length >= 1;
    case "chain": return l.filter((t) => s.props[t].type === "chain").length >= 1; case "mini": return n("miniWin") >= 5; case "stock": return P.stocks.reduce((a, b) => a + b, 0) >= 50; case "dest": return n("destHit") >= 3; case "cards": return n("cards") >= 12; case "cash": return P.cash + P.dep >= 12000 + extraCash(s.mode);
  }
  return false;
}
/** 开局的钱比标准多多少；抢先达标的目标和存钱任务跟着加，不然一开局就赢了。 */
const extraCash = (m: Mode) => (m.cash ?? RULES.cash) - RULES.cash;
export const startingWorth = (m: Mode) => (m.cash ?? RULES.cash) * (m.team ? 2 : 1);
export const targetOf = (m: Mode) => m.target ?? (RULES.target + extraCash(m)) * (m.team ? 2 : 1);
export const goalText = (s: State, p: number) => { const g = s.players[p].goal; return g === "cash" ? `结束时现金加存款有 ${12000 + extraCash(s.mode)} 元` : GOALS.find((x) => x.id === g)!.text; };
const TITLES: [string, string, (P: Player) => number][] = [
  ["最惨房客", "付租最多", (P) => P.stat["-rent"] ?? 0], ["赌神", "二十一点和赛马赢最多点券", (P) => P.stat.bjWin ?? 0], ["包工头", "加盖最多", (P) => P.stat.built ?? 0], ["小游戏之王", "小游戏赢最多", (P) => P.stat.miniWin ?? 0],
  ["整蛊大师", "道具用得最多", (P) => P.stat.cards ?? 0], ["医院常客", "进医院和监狱最多", (P) => (P.stat.hosp ?? 0) + (P.stat.jail ?? 0)], ["人肉沙包", "被人用道具坑最多", (P) => P.stat.hit ?? 0], ["马拉松", "走得最远", (P) => P.stat.steps ?? 0],
];
/** 记一笔各人的总资产，结算画走势用。老存档开局没记，就从现在记起。 */
function mark(s: State) { (s.wealth ??= []).push(s.players.map((_, i) => worth(s, i))); }
function finish(s: State) {
  for (const p of alive(s)) if (goalDone(s, p)) { gain(s, p, RULES.goal, "goal"); s.goals.push(p); ev(s, "note", { p, text: `完成秘密任务“${goalText(s, p)}”，拿 ${RULES.goal} 元` }); }
  // 每个称号给最高的那个人，一人最多两个
  for (const [name, text, f] of TITLES) { const l = s.players.map((P, i) => [f(P), i]).sort((a, b) => b[0] - a[0]); if (l[0][0] > 0 && l[0][0] > (l[1]?.[0] ?? 0) && s.awards.filter((a) => a.p === l[0][1]).length < 2) { s.awards.push({ p: l[0][1], name, text }); gain(s, l[0][1], RULES.award, "award"); } }
  mark(s); s.over = true; s.pend = null; ev(s, "over", { rank: leader(s) });
}
/** 后面还有没有开奖。没有就不卖了，免得白花钱。 */
export const lottoOpen = (s: State) => { const no = s.round + 1; return no + ((5 - (no % RULES.month) + RULES.month) % RULES.month) <= s.rounds; };
/** 开奖：没人中就留到下个月，买过的号码也留着；有人中就全拿走，重新开始。 */
function drawLotto(s: State) {
  const n = 1 + Math.floor(rnd(s) * RULES.lotto.numbers), w = alive(s).filter((i) => s.players[i].lotto.includes(n));
  if (!w.length) { ev(s, "lotto", { n, who: [], text: `乐透开出 ${n} 号，没人中，奖金和号码都留到下个月` }); return; }
  const a = s.pool; gain(s, w[0], a, "lotto"); s.pool = RULES.lotto.seed; s.players.forEach((P) => (P.lotto = [])); ev(s, "lotto", { n, who: w, text: `乐透开出 ${n} 号，P${w[0]} 拿走奖金池 ${a} 元` });
}
function step(s: State, left: number) {
  const p = s.cur, P = s.players[p]; if (P.out) return; if (left <= 0) { s.todo.push({ t: "land" }); return; }
  const nx = nextOf(s, P.pos, P.back); if (nx.length > 1) { if (asleep(P)) { enter(s, pick(s, nx), left); return; } s.pend = { k: "fork", p, options: nx, left }; return; }
  enter(s, nx[0], left);
}
/** 拿走这一格的宝箱、礼物箱，遇上神仙和随从。 */
function grab(s: State, p: number, t: TileId) {
  const P = s.players[p];
  if (s.chests.includes(t)) { s.chests = s.chests.filter((x) => x !== t); P.pt += RULES.chest; stat(P, "ptChest", RULES.chest); ev(s, "chest", { p, n: RULES.chest, text: `抢到宝箱，拿 ${RULES.chest} 点券` }); }
  if (s.gifts.includes(t)) { s.gifts = s.gifts.filter((x) => x !== t); for (let i = P.role === "star" ? 2 : 1; i > 0; i--) addCard(s, p, pick(s, TOOLS)); }
  if (s.gods[t]) { const g = s.gods[t]; delete s.gods[t]; setGod(s, p, g); }
  if (s.pets[t]) { const g = s.pets[t]; delete s.pets[t]; setPet(s, p, g); }
}
/** 碰到这一格的怪人；出局或被带走就返回 true，后面不用再算。 */
function meet(s: State, p: number, t: TileId): boolean {
  const P = s.players[p];
  const npc = s.npcs[t]; if (npc) {
    if (npc === "beggar" && P.role === "rich") ev(s, "note", { p, text: "乞丐不敢伸手" }); else if (npc === "beggar") { pay(s, p, 100, null, "event"); if (P.out) return true; P.pt += 10; ev(s, "npc", { p, text: "碰到乞丐，给他 100 元，拿到 10 点券" }); }
    if (npc === "thief") { delete s.npcs[t]; const i = Math.floor(rnd(s) * P.cards.length); if (P.cards.length) ev(s, "npc", { p, text: `碰到扒手，被偷了${CARD[P.cards.splice(i, 1)[0]].name}` }); else { pay(s, p, 200, null, "event"); ev(s, "npc", { p, text: "碰到扒手，被偷了 200 元" }); if (P.out) return true; } }
    if (npc === "alien") { delete s.npcs[t]; P.pos = spot(s); P.via = "small"; ev(s, "jump", { p, tile: P.pos, text: `被外星人带到${TILES[P.pos].name}` }); s.todo.push({ t: "land" }); return true; }
  }
  return false;
}
function enter(s: State, t: TileId, left: number) {
  const p = s.cur, P = s.players[p], from = P.pos, M = mapOf(s); P.pos = t; ev(s, "step", { p, tile: t }); stat(P, "steps"); let rest = left - 1; if (!P.back) P.since++;
  if (!P.back && M.via[t]) P.via = M.via[t]; if (!P.back && s.cut?.at === from && s.cut.to === t) P.via = "small";
  if (s.coins[t]) { P.pt += s.coins[t]; stat(P, "ptRoad", s.coins[t]); ev(s, "coin", { p, n: s.coins[t] }); delete s.coins[t]; }
  if (!s.mode.exact) grab(s, p, t);
  if (s.dest === t) { const D = destPrize(s, p); gain(s, p, D.cash, "dest"); P.pt += D.pt; stat(P, "destHit"); ev(s, "reach", { p, text: `先到目的地，拿 ${D.cash} 元和 ${D.pt} 点券` }); newDest(s); }
  // 碰到别人：坏神仙和炸弹传过去，招财猫和史莱姆抢过来
  const o = s.players.findIndex((Q, i) => i !== p && !Q.out && Q.pos === t);
  if (o >= 0) {
    const O = s.players[o], friend = s.mode.team && teamOf(s, o) === teamOf(s, p);
    if (P.god && !GOD[P.god.id].good && !immune(O, P.god.id)) { const g = P.god; P.god = null; setGod(s, o, g.id, g.left, false); }
    if (P.bomb) { O.bomb = P.bomb; O.bombBy = P.bombBy; P.bomb = 0; ev(s, "bomb", { p: o, text: `炸弹传到手里，还剩 ${O.bomb} 步` }); }
    const lift = friend ? 0 : (P.pet?.id === "rat" ? 10 : 0); if (lift) { const a = Math.min(lift, O.pt); O.pt -= a; P.pt += a; if (a) ev(s, "note", { p, text: `从 P${o} 身上顺走 ${a} 点券` }); }
    if (!friend && (O.pet?.id === "cat" || O.pet?.id === "slime")) { const g = O.pet; O.pet = null; P.pet = g; ev(s, "pet", { p, pet: g.id, text: `把 P${o} 的${PET[g.id].name}拐走了` }); }
  }
  if (P.bomb && --P.bomb === 0) { const by = P.bombBy ?? -1; ev(s, "boom", { p, text: "炸弹爆炸，一块地少一层楼" }); const l = owned(s, p).filter((x) => s.props[x].lv > 0); if (l.length) hitLot(s, pick(s, l)); if (sendTo(s, p, "hosp", RULES.days.blast, false, "身上的炸弹炸了")) { avenge(s, p, by, () => sendTo(s, by, "hosp", RULES.days.blast, false, "被复仇卡拉下水")); return; } rest = 0; }
  const b = s.blocks[t]; if (b) { delete s.blocks[t]; rest = 0; if (b === "mine") { ev(s, "boom", { p, text: "踩到地雷" }); if (sendTo(s, p, "hosp", RULES.days.hosp, false, "踩到地雷")) { const by = s.laid?.[t] ?? -1; avenge(s, p, by, () => sendTo(s, by, "hosp", RULES.days.hosp, false, "被复仇卡拉下水")); return; } } else ev(s, "note", { p, text: "被路障拦下" }); }
  if (!s.mode.exact && meet(s, p, t)) return;
  const q = s.props[t];
  if (q && q.owner !== p && P.truck && s.quota > 0 && !(s.mode.team && teamOf(s, q.owner) === teamOf(s, p)) && hitLot(s, t)) { s.quota--; claim(s, p, q.owner); }
  s.todo.push({ t: "step", left: rest });
  if (t === M.start) { if (P.back || P.since < M.minLap) { P.since = 0; P.via = "big"; ev(s, "note", { p, text: "没绕够一圈，这次没有工资" }); } else s.todo.push({ t: "pend", pend: { k: "bank", p, wage: wage(s, p) } }); }
  if (t === M.hosp || t === M.jail) { const w = alive(s).filter((i) => i !== p && s.players[i].stuck > 0 && s.players[i].pos === t && s.players[i].where !== "trip" && s.players[i].where !== "hotel"), l = P.pt >= RULES.crook.cost ? CROOKS.filter((c) => M[c.home] === t && !s.crooks.some((x) => x.id === c.id)).map((c) => c.id) : []; if ((w.length && P.pt >= RULES.bail) || l.length) s.todo.push({ t: "pend", pend: { k: "free", p, who: w, crooks: l } }); }
  if (TILES[t].kind === "task" && !P.task && !asleep(P)) s.todo.push({ t: "pend", pend: { k: "task", p, ids: some(s, TASKS, 3).map((x) => x.id) } });
  if (TILES[t].kind === "shop") s.todo.push({ t: "pend", pend: { k: "shop", p, offer: offer(s, p) } });
}
function offer(s: State, p: number, n = 5, black = false) { const m = (s.sale ? 0.7 : 1) * (s.players[p].role === "vip" ? 0.85 : 1) * (black ? RULES.black.rate : 1); return some(s, black ? BLACK : SALE, n).map((c) => ({ id: c.id, cost: Math.round(c.cost * m) })); }
function startMini(s: State, kind: "all" | "duel", who?: number[], o: { grand?: number; hero?: number; stake?: StakeInfo; game?: MiniId } = {}) {
  const live = alive(s), l = MINIS.filter((m) => (kind === "all" ? m.all && (live.length > 2 || m.duel) : m.duel)); s.got++; s.minis++; let fresh = l.filter((m) => !s.played.includes(m.id)); if (!fresh.length) { s.played = s.played.filter((id) => !l.some((m) => m.id === id)); fresh = l; } const game = o.game ?? pick(s, fresh).id; if (!s.played.includes(game)) s.played.push(game);
  s.todo.push({ t: "pend", pend: { k: "mini", p: -1, game, who: who ?? live, seed: Math.floor(rnd(s) * 1e9), got: {}, bets: {}, all: kind === "all", grand: o.grand, hero: o.hero, stake: o.stake, prize: game === "sealed" ? pick(s, CARDS.filter((c) => c.cost >= 65)).id : undefined } });
}
function land(s: State) {
  const p = s.cur, P = s.players[p]; if (P.out || P.stuck) return; const t = P.pos; if (s.mode.exact) { grab(s, p, t); if (meet(s, p, t)) return; } const T = TILES[t], q = s.props[t]; ev(s, "land", { p, tile: t });
  if (T.price) {
    const cost = buyCost(s, t, p);
    if (q && P.god?.id === "tian" && raiseLot(s, t)) ev(s, "build", { p, tile: t, n: 0, text: `天使把${T.name}加盖到 ${q.lv} 层` });
    if (P.god?.id === "mo") hitLot(s, t);
    if (!q) { if (!cursed(P) && !asleep(P) && P.cash >= cost) s.pend = { k: "buy", p, tile: t, price: cost }; return; }
    if (q.owner === p) { if (!asleep(P) && canBuild(s, p, t) && P.cash >= upCost(s, t, p)) s.pend = { k: "build", p, tile: t }; return; }
    if (P.god?.id === "tu" && !q.mort && !allied(s, p, q.owner)) { const o = q.owner; give(s, t, p); ev(s, "buy", { p, from: o, tile: t, text: `土地公帮忙，把 P${o} 的${T.name}占了` }); return; }
    askRent(s, t); return;
  }
  const live = alive(s);
  switch (T.kind) {
    case "all": case "duel":
      if (s.got) { P.pt += RULES.miniCapPt; ev(s, "note", { p, text: `这一轮已经比过了，领 ${RULES.miniCapPt} 点券` }); return; }
      if (T.kind === "all") startMini(s, "all"); else if (asleep(P)) startMini(s, "duel", [p, pick(s, live.filter((i) => i !== p))]); else s.pend = { k: "duel", p }; return;
    case "fate": { const i = Math.floor(rnd(s) * FATES.length); ev(s, "fate", { p, text: FATES[i].text }); fx(s, p, FATES[i].fx, true); return; }
    case "news": news(s, p); return;
    case "chance": s.pend = { k: "chance", p, idx: Math.floor(rnd(s) * CHANCES.length) }; return;
    case "magic": s.pend = { k: "magic", p, ids: some(s, MAGICS, 3).map((m) => m.id) }; return;
    case "shop": if (chairman(s, 0) === p) { ev(s, "note", { p, text: "是百货公司老板，白拿一件道具" }); addCard(s, p, pick(s, TOOLS)); } return;
    case "oil": case "site": case "tour": case "tech": visit(s, p, FIRMS.findIndex((f) => f.kind === T.kind)); return;
    case "lotto": if (!lottoOpen(s)) ev(s, "note", { p, text: "后面不再开奖，乐透停售了" }); else if (P.cash >= RULES.lotto.price) s.pend = { k: "lotto", p }; return;
    case "casino": s.pend = { k: "stake", p }; return;
    case "metro": if (P.cash >= RULES.metro) s.pend = { k: "metro", p, options: mapOf(s).tiles.filter((x) => x !== t && TILES[x].kind === "metro") }; return;
    case "pool": { const n = Math.min(RULES.poolTake.max, round10(s.pool * RULES.poolTake.rate)); s.pool -= n; gain(s, p, n, "pool"); ev(s, "note", { p, text: `从奖金池抽走 ${n} 元` }); return; }
    case "black": s.pend = { k: "shop", p, black: true, offer: offer(s, p, 3, true) }; return;
    case "hosp": if (P.god && !GOD[P.god.id].good) { ev(s, "note", { p, text: `医生治好了${GOD[P.god.id].name}` }); P.god = null; } else { P.pt += 10; ev(s, "note", { p, text: "来体检，领 10 点券" }); } return;
    case "jail": P.pt += 10; ev(s, "note", { p, text: "来探监，领 10 点券" }); return;
  }
}
/** 财神帮忙：小财神一半，大财神全免。 */
const god1 = (g?: GodId) => (g === "cai" ? 0.5 : g === "cai2" ? 0 : 1);
/** 停在公司：老板不是自己人就付钱，钱先放在公司里，分红那天再分。然后可以买股份。 */
function visit(s: State, p: number, c: number) {
  const P = s.players[p], boss = chairman(s, c), F = RULES.firm, kind = FIRMS[c].kind, name = COMPANIES[c], mine = boss === p || (boss >= 0 && allied(s, boss, p)); let n = 0, days = 0;
  if (boss >= 0 && !mine) {
    if (kind === "oil" && P.car) n = F.oil * (s.steps || 1); if (kind === "tech") n = F.tech + F.techUp * s.round;
    if (kind === "tour") { const g = P.god?.id; if (g === "fu" || g === "fu2" || g === "tian") ev(s, "shield", { p, text: `${GOD[g].name}保佑，不用去旅游` }); else { days = 1 + Math.floor(rnd(s) * 3); n = F.tour * days; } }
    n = round10(n * god1(P.god?.id)); if (n || days) { const a = earn(s, c, pay(s, p, n, null, "firm")); ev(s, "firm", { p, to: boss, co: c, n: a, text: days ? `被带去旅游 ${days} 回合，付${name} ${a} 元` : `付${name} ${a} 元` }); }
    if (P.out) return; if (days) { P.stuck = days; P.where = "trip"; P.why = `停在${name}`; return; }
  }
  /* 停在公司，能打听到这一轮的生意 */ plan(s); (market(s).heard ??= [[], [], [], [], []])[c].push(p);
  if (asleep(P)) return; /* 停在公司门口，涨停也能买，原版就是这样 */ if (P.cash >= s.price[c] && freeShares(s, c)) s.todo.push({ t: "pend", pend: { k: "firm", p, co: c } });
  if (kind === "site" && boss >= 0 && siteLots(s, p).length) s.todo.push({ t: "pend", pend: { k: "site", p, fee: !mine } });
}
/** 客人付给公司的钱，轮末会带着股价涨。 */
function earn(s: State, c: number, n: number) { s.profit[c] += n; market(s).biz[c] += n; return n; }
/** 分红：公司赚的钱按股份分给股东；亏了股东按股份赔，没卖出去的股份归银行赔。 */
function dividend(s: State) {
  const lost: Record<number, number> = {}, paid: string[] = [], bad: string[] = [];
  s.profit.forEach((n, c) => {
    const all = s.players.reduce((a, P) => a + P.stocks[c], 0); if (!n || !all) { if (n < 0) s.profit[c] = 0; return; } const l: string[] = [];
    s.players.forEach((P, i) => { const k = P.stocks[c]; if (!k) return; const a = Math.round((Math.abs(n) * k) / (n > 0 ? all : RULES.stock.float)); if (!a) return; if (n > 0) gain(s, i, a, "dividend"); else lost[i] = (lost[i] ?? 0) + a; l.push(`P${i} ${n > 0 ? "拿" : "赔"} ${a} 元`); }); s.profit[c] = 0;
    if (l.length) (n > 0 ? paid : bad).push(`${COMPANIES[c]}：${l.join("，")}`);
  });
  if (paid.length) ev(s, "note", { text: `月中分红，${paid.join("；")}` });
  if (bad.length) { ev(s, "note", { text: `公司亏了钱，股东按股份赔，${bad.join("；")}` }); for (const [p, n] of Object.entries(lost)) pay(s, +p, n, null, "loss"); }
}
/** 租金该付给谁：有房东体验卡就付给用卡的人。 */
const landlord = (s: State, t: TileId) => s.props[t].guest?.p ?? s.props[t].owner;
export function rentFor(s: State, p: number, t: TileId) { const g = s.players[p].god?.id, to = landlord(s, t); if (to === p || allied(s, to, p) || asleep(s.players[to]) || (s.players[to].stuck > 0 && s.players[to].where !== "hotel")) return 0; let a = rentOf(s, t, s.steps || 4) * god1(g); if (s.players[to].role === "rent") a *= 1.2; if (s.players[p].role === "old") a *= 0.8; if (g === "qiong") a *= 1.5; if (g === "qiong2") a *= 2; if (s.players[to].trap) a *= 1.5; return Math.min(rentCap(s), round10(a)); }
function askRent(s: State, t: TileId) {
  const p = s.cur, P = s.players[p]; let a = rentFor(s, p, t), nights = 0; if (a && s.props[t].type === "hotel") { nights = 1 + Math.floor(rnd(s) * RULES.hotel.nights); a = Math.min(rentCap(s), a * nights); } if (a && s.props[t].type === "mall") { const k = 1 + Math.floor(rnd(s) * 3); a = Math.min(rentCap(s), a * k); ev(s, "note", { p, text: `在商场转盘转到 ${k} 倍` }); } if (!a) { ev(s, "note", { p, text: "这里现在不用付租" }); return; }
  if (P.pet?.id === "ghost" && rnd(s) < 0.2) { ev(s, "note", { p, text: `小幽灵让房东看不见你，省下 ${a} 元` }); return; }
  const buyout = lotValue(s, t); if (P.cards.includes("free") || (P.cards.includes("buy") && P.cash >= buyout)) s.pend = { k: "rent", p, tile: t, amount: a, buyout, ...(nights ? { nights } : {}) }; else payRent(s, t, a, nights);
}
function payRent(s: State, t: TileId, a: number, nights = 0) {
  const p = s.cur, o = landlord(s, t), T = TILES[t], O = s.players[o]; const paid = pay(s, p, a, o, "rent"); if (paid > (s.topRent?.n ?? 0)) s.topRent = { r: s.round, p, to: o, n: paid, tile: t }; stat(s.players[p], "rentHit"); stat(O, "rentGot"); if (s.props[t]) s.props[t].fee = (s.props[t].fee ?? 0) + paid; s.players[p].stat.maxRent = Math.max(s.players[p].stat.maxRent ?? 0, paid);
  ev(s, "rent", { p, to: o, tile: t, n: paid, text: nights ? `在${T.name}酒店住 ${nights} 晚，付 ${paid} 元` : `在${T.name}付租 ${paid} 元` }); if (O.trap) { O.trap = false; ev(s, "note", { p: o, text: "过路费陷阱生效，多收五成" }); } claim(s, o, p);
  const P = s.players[p]; if (nights && !P.out) { const g = P.god?.id; if (g === "fu" || g === "fu2" || g === "tian") ev(s, "shield", { p, text: `${GOD[g].name}保佑，不用住下` }); else { P.stuck = nights; P.where = "hotel"; P.why = `停在P${o}的酒店`; } }
}
/** 第几轮结束时来公共事件：3、8、13……，和选市长撞上就晚一轮。 */
export const showAt = (no: number) => { const k = no % RULES.show.every; return k === 3 ? no % RULES.mayorEvery !== 0 : k === 4 && (no - 1) % RULES.mayorEvery === 0; };
/** 能拆迁的地：有主、没抵押，楼不超过两层，免得赔出天价。 */
const razable = (s: State) => mapOf(s).props.filter((t) => { const q = s.props[t]; return q && !q.mort && q.lv <= 2 && !q.type && TILES[t].kind === "lot"; });
/** 现在来这条有没有意思。 */
function apt(s: State, id: NewsId): boolean {
  if (id === "demolish") return razable(s).length > 0; if (id === "eleven") return Object.values(s.props).some((q) => q.type === "mall" || q.type === "chain"); if (id === "tickets") return lottoOpen(s);
  if (id === "typhoon") return Object.entries(s.props).some(([t, q]) => q.lv > 0 && TILES[t].street >= 0); if (id === "auction") return mapOf(s).props.some((t) => !s.props[t]); if (id === "ballotTax" || id === "ballotGift") return alive(s).length > 2; return true;
}
/** 提前一轮预告，连落在哪都说清楚，大家才来得及躲或者抢。 */
function foretell(s: State, at: number) {
  let l = PUBLIC.filter((x) => !s.told?.includes(x) && apt(s, x)); if (!l.length) { s.told = []; l = PUBLIC.filter((x) => apt(s, x)); } const id = pick(s, l), S = streetsOf(s);
  const full = S.filter((S) => S.tiles.some((t) => (id === "typhoon" ? s.props[t]?.lv > 0 : s.props[t])));
  s.soon = { id, at, ...(id === "typhoon" || id === "festival" || id === "roadwork" ? { street: pick(s, full.length ? full : S).id } : id === "demolish" ? { tile: pick(s, razable(s)) } : id === "auction" ? { tile: pick(s, mapOf(s).props.filter((t) => !s.props[t])) } : {}) };
  ev(s, "news", { title: "预告", tile: s.soon.tile, text: `预告：下一轮结束时${soonText(s)}` });
}
/** 预告的一句话。 */
export function soonText(s: State): string { const x = s.soon; if (!x) return ""; const N = NEWS.find((n) => n.id === x.id)!, at = x.street !== undefined ? STREETS[x.street].name : x.tile ? TILES[x.tile].name : ""; return `${N.title}，${at ? N.text.replace(/随机一条街|一块无主地|一块有主的地/, at) : N.text}`; }
function news(s: State, p: number | undefined, id?: NewsId, at: { street?: number; tile?: TileId } = {}) {
  const N = id ? NEWS.find((x) => x.id === id)! : pick(s, NEWS.filter((x) => apt(s, x.id))); let extra = ""; const st = at.street ?? pick(s, streetsOf(s)).id, order = ranks(s), all = alive(s);
  switch (N.id) {
    case "boom": case "slump": for (let c = 0; c < 5; c++) move(s, c, N.id === "boom" ? RULES.stock.news : -RULES.stock.news); break;
    case "gift": all.forEach((i) => gain(s, i, 400, "event")); break;
    case "wealthTax": pay(s, order[0], 800, "pool", "event"); extra = `P${order[0]}`; break;
    case "subsidy": gain(s, order.at(-1)!, 800, "event"); extra = `P${order.at(-1)}`; break;
    case "typhoon": STREETS[st].tiles.forEach((t) => hitLot(s, t)); extra = STREETS[st].name; break;
    case "festival": s.raise[st] = 3; extra = STREETS[st].name; break;
    case "roadwork": s.seal[st] = 2; extra = STREETS[st].name; break;
    case "sale": s.sale = 3; break; case "gods": spawnGod(s); spawnGod(s); break; case "coins": scatter(s, 6); break;
    case "rentUp": s.city = { mul: 1.2, left: 2 }; break; case "rentDown": s.city = { mul: 0.8, left: 2 }; break;
    case "interest": s.players.forEach((P) => (P.dep += Math.min(500, round10(P.dep * 0.1)))); break;
    case "race": if (s.got) all.forEach((i) => (s.players[i].pt += 10)); else startMini(s, "all"); break;
    case "auction": { const f = mapOf(s).props.filter((t) => !s.props[t]); if (f.length) { const t = at.tile && f.includes(at.tile) ? at.tile : pick(s, f); extra = TILES[t].name; s.todo.push({ t: "pend", pend: { k: "auction", p: -1, tile: t, got: {} } }); } else all.forEach((i) => gain(s, i, 200, "event")); break; }
    case "ballotTax": case "ballotGift": if (all.length > 2) s.todo.push({ t: "pend", pend: { k: "vote", p: -1, kind: N.id === "ballotTax" ? "tax" : "gift", got: {} } }); break;
    case "fund": s.todo.push({ t: "pend", pend: { k: "fund", p: -1, got: {} } }); break;
    case "closed": extra = closeRoad(s); break; case "newRoad": extra = openCut(s); break; case "strangers": spawnNpc(s); spawnNpc(s); break;
    case "gala": s.todo.push({ t: "pend", pend: { k: "gala", p: -1, got: {} } }); break; case "eleven": s.eleven = 3; break;
    case "demolish": { const l = razable(s), t = at.tile && l.includes(at.tile) ? at.tile : l.length ? pick(s, l) : ""; if (!t) { extra = "没有合适的地，这次不拆了"; break; } const o = s.props[t].owner, v = round10(lotValue(s, t) * RULES.show.pay); delete s.props[t]; gain(s, o, v, "event"); extra = `${TILES[t].name}，P${o} 拿到 ${v} 元`; break; }
    case "tickets": { const l: string[] = []; if (lottoOpen(s)) for (const i of all) { const f = Array.from({ length: RULES.lotto.numbers }, (_, k) => k + 1).filter((n) => !s.players.some((Q) => Q.lotto.includes(n))); if (f.length) { const n = pick(s, f); s.players[i].lotto.push(n); l.push(`P${i} ${n} 号`); } else { s.players[i].pt += 20; l.push(`P${i} 号码送完了，给 20 点券`); } } extra = l.join("，"); break; }
  }
  ev(s, "news", { p, id: N.id, title: N.title, extra, text: `${N.title}：${N.text}` });
}

/* ---------- 操作 ---------- */
const hand = (cards: number[]) => { let t = cards.reduce((a, c) => a + c, 0), n = cards.filter((c) => c === 11).length; while (t > 21 && n--) t -= 10; return t; };
export const bjTotal = hand;
const draw21 = (s: State) => { const c = 1 + Math.floor(rnd(s) * 13); return c === 1 ? 11 : Math.min(10, c); };
/** 路上离这个人最近的神仙，前后都算。 */
export function nearGod(s: State, p: number): TileId | undefined { const seen = new Set([s.players[p].pos]); let f = [...seen]; while (f.length) { const g = f.find((t) => s.gods[t]); if (g) return g; f = [...new Set(f.flatMap((t) => [...TILES[t].next, ...TILES[t].prev]))].filter((t) => !seen.has(t)); f.forEach((t) => seen.add(t)); } }
export const cardPlayable = (s: State, p: number, id: CardId) => {
  const P = s.players[p]; if (CARD[id].keep) return false; if (id === "send") return !!P.bomb || !!(P.god && !GOD[P.god.id].good); if (id === "undo") return !!P.regret && !(P.regret.tile && s.props[P.regret.tile]?.owner !== p);
  if (id === "remodel") return canRemodel(s, p); if (id === "hammer") return canHammer(s, p); if (id === "moto") return P.car < 2; if (id === "car") return P.car < 3; if (id === "bounty") return P.cash >= RULES.bountyCard; if (id === "invite") return Object.keys(s.gods).length > 0; if (id === "copy") return s.players.some((Q, i) => i !== p && Q.cards.some((c) => c !== "copy")); return true;
};
const swapKeep = (P: Player, c: CardId) => { const i = P.cards.indexOf(c); if (i < 0) return false; P.cards.splice(i, 1); stat(P, "cards"); return true; };

/** 不管轮到谁都能做的事：股票、卖地、抵押、赎回、还钱、说话。 */
const SIDE = new Set(["stock", "sell", "mort", "redeem", "repay", "say"]);
function side(s: State, by: number, x: Action, door = false): string | null {
  const P = s.players[by], q = s.props[x.tile]; if (P.stuck > 0 && x.a === "stock") return "坐牢、住院和旅游时不能交易";
  switch (x.a) {
    case "say": ev(s, "say", { p: by, text: String(x.text ?? "").slice(0, 20) }); return null;
    case "stock": {
      const c = x.co, n = x.n; if (!(c >= 0 && c < 5) || !Number.isInteger(n) || !n) return "数量不对";
      if (n > 0) { const cost = Math.round(n * s.price[c]); if (halted(s, c) > 0 && !door) return "涨停了，买不进"; if (n > freeShares(s, c)) return "没有这么多股"; if (P.stocks[c] + n > RULES.stock.maxEach) return `每家最多 ${RULES.stock.maxEach} 股`; if (cost > P.cash) return "现金不够"; coin(s, by, -cost, "stock"); shares(P, c, n, cost); stat(P, "stockIn", cost); }
      else { if (P.stocks[c] < -n) return "没有这么多股"; if (halted(s, c) < 0) return "跌停了，卖不掉"; const g = Math.round(-n * s.price[c] * 0.98); coin(s, by, g, "stock"); shares(P, c, n, 0); stat(P, "stockOut", g); }
      ev(s, "stock", { p: by, co: c, n, text: `${n > 0 ? "买进" : "卖出"}${COMPANIES[c]} ${Math.abs(n)} 股` }); (market(s).flow ??= [0, 0, 0, 0, 0])[c] += n; newBoss(s, c); return null;
    }
    case "sell": if (q?.owner !== by) return "不是你的地"; if (inPlay(s, x.tile)) return "这块地正在谈"; sellLot(s, by, x.tile); return null;
    case "mort": if (q?.owner !== by) return "不是你的地"; if (q.mort) return "已经抵押了"; if (inPlay(s, x.tile)) return "这块地正在谈"; mortgage(s, by, x.tile); return null;
    case "redeem": if (q?.owner !== by || !q.mort) return "没有抵押"; if (P.cash < q.mort.due) return "现金不够"; coin(s, by, -q.mort.due, "mort"); delete q.mort; ev(s, "mort", { p: by, tile: x.tile, text: `赎回${TILES[x.tile].name}` }); return null;
    default: { const d = s.debts.find((d) => d.from === by && d.to === x.to); if (!d) return "没有欠他钱"; if (P.cash < d.due) return "现金不够"; coin(s, by, -d.due, "debt", d.to); gain(s, d.to, d.due, "debt", by); s.debts.splice(s.debts.indexOf(d), 1); ev(s, "note", { p: by, text: `提前还给 P${d.to} ${d.due} 元` }); return null; }
  }
}
/** 正在谈价、拍卖、付租或当赌注的地，中途不能卖掉或抵押。 */
const inPlay = (s: State, t: TileId) => { const all = [s.pend, ...s.todo.map((x) => (x.t === "pend" ? x.pend : null))]; return all.some((d) => d && (("tile" in d && d.tile === t) || ("stake" in d && typeof d.stake === "object" && (d.stake?.mine === t || d.stake?.theirs === t)) || (d.k === "react" && (d.x.tile === t || d.x.mine === t)))); };
/** 能谈能抵的地：没有抵押，也没有被谈着。 */
const free = (s: State, t: TileId) => !!s.props[t] && !s.props[t].mort && !inPlay(s, t);

/** 执行一个操作；不合法时返回错误文字，状态不变。 */
export function apply(s: State, by: number, x: Action): string | null {
  const d = s.pend, P = s.players[by]; if (!d || s.over) return "现在不能操作"; if (!P) return "没有这个玩家"; if (P.out) return "你已经出局了";
  if (x.a === "vehicle" && d.k !== "act") return "请在自己掷骰前购买";
  if (x.a === "say" || SIDE.has(x.a) && !(d.k === "mini" || d.k === "shop" && x.a === "sell")) { s.ev = []; return side(s, by, x); }
  if (x.a === "offer") { if (d.k !== "act") return "等这一步做完再谈"; s.ev = []; return offerLot(s, by, x); }
  if (d.p >= 0 ? d.p !== by : !waiting(s).includes(by)) return "还没轮到你"; s.ev = [];
  const done = () => { s.pend = null; run(s); return null; };
  switch (d.k) {
    case "act": return act(s, by, x, d);
    case "free": if (x.a === "hire") { const C = CROOK[x.id as CrookId]; if (!C || !d.crooks.includes(C.id)) return "选一个恶人"; if (P.pt < RULES.crook.cost) return "点券不够"; P.pt -= RULES.crook.cost; stat(P, "hired"); s.crooks.push({ id: C.id, by, pos: P.pos, n: 0 }); ev(s, "hire", { p: by, id: C.id, tile: P.pos, text: `花 ${RULES.crook.cost} 点券保出${C.name}` }); return done(); } if (x.a === "free") { if (!d.who.includes(x.to) || !s.players[x.to].stuck) return "选一个被关着的人"; if (P.pt < RULES.bail) return "点券不够"; P.pt -= RULES.bail; s.players[x.to].stuck = 0; s.players[x.to].where = null; ev(s, "note", { p: by, text: `花 ${RULES.bail} 点券，把 P${x.to} 放出来了` }); } return done();
    case "firm": if (x.n) { const e = side(s, by, { a: "stock", co: d.co, n: Math.abs(x.n) }, true); if (e) return e; } return done();
    case "site": if (x.tile) { if (!siteLots(s, by).includes(x.tile)) return "选一块自己能加盖的地"; if (badType(s, x.tile, x.type)) return "先选建筑"; const c = d.fee ? upCost(s, x.tile, by) : 0; if (P.cash < c) return "现金不够"; coin(s, by, -c, "build"); P.coupon = d.fee ? false : P.coupon; earn(s, 2, c); raiseLot(s, x.tile, x.type); stat(P, "built"); ev(s, "build", { p: by, tile: x.tile, n: c, text: `建设公司把${TILES[x.tile].name}盖到 ${s.props[x.tile].lv} 层，${c ? `花 ${c} 元` : "老板免费"}` }); } return done();
    case "fork": if (!d.options.includes(x.to)) return "不能走这条路"; s.pend = null; enter(s, x.to, d.left); run(s); return null;
    case "bank": {
      const m = Math.round(x.dep ?? 0), l = Math.round(x.loan ?? 0); if (l > 0 && P.loan + l > RULES.loanMax) return `最多借 ${RULES.loanMax} 元`; if (l < 0 && -l > P.loan) return "没欠这么多"; if (m < 0 && -m > P.dep) return "存款不够"; if (P.cash - m + l < 0) return "现金不够";
      coin(s, by, -m, "bank"); coin(s, by, l, "loan"); P.dep += m; P.loan += l; if (m || l) ev(s, "note", { p: by, text: [m > 0 && `存 ${m} 元`, m < 0 && `取 ${-m} 元`, l > 0 && `借 ${l} 元`, l < 0 && `还 ${-l} 元`].filter(Boolean).join("，") }); return done();
    }
    case "shop": {
      if (x.a === "leave") { if (P.role === "trick" && !d.black) addCard(s, by, "turtle"); return done(); }
      if (x.a === "sellCard") { const i = P.cards.indexOf(x.card); if (i < 0) return "没有这张"; P.cards.splice(i, 1); P.pt += Math.round(CARD[x.card as CardId].cost * 0.4); return null; }
      const i = d.offer.findIndex((o) => o.id === x.card); if (i < 0) return "没有这张"; const o = d.offer[i]; if (P.pt < o.cost) return "点券不够"; if (P.cards.length >= handCap(P)) return "道具满了"; P.pt -= o.cost; stat(P, "ptSpent", o.cost); if (!d.black) earn(s, 0, o.cost * RULES.firm.shop); d.offer.splice(i, 1);
      if (d.black && rnd(s) < RULES.black.fake) ev(s, "note", { p: by, text: `买到假货，${CARD[o.id].name}是空盒子` }); else addCard(s, by, o.id); return null;
    }
    case "build": {
      if (x.a !== "build") return done(); const t = d.tile, q = s.props[t], T = TILES[t], n = x.n ?? 1; if (!canBuild(s, by, t)) return "这块地不能加盖";
      if (!Number.isInteger(n) || n < 1 || n > RULES.buildMax) return "层数不对"; const c = buildCost(s, t, by, n); if (P.cash < c) return "现金不够"; if (T.kind === "big" && !q.type && (!BIG[x.type as BigType] || x.type === "park")) return "先选建筑";
      coin(s, by, -c, "build"); P.coupon = false; stat(P, "built", n);
      if (T.kind === "big" && !q.type) q.type = x.type; q.lv += n; if ((P.god?.id === "fu" || P.god?.id === "fu2") && q.lv < RULES.maxLevel) { q.lv++; ev(s, "note", { p: by, text: `${GOD[P.god.id].name}帮忙，免费多盖一层` }); } ev(s, "build", { p: by, tile: t, n: c, text: `${T.kind === "big" ? BIG[q.type as BigType].name : T.name}盖到 ${q.lv} 层，花 ${c} 元` }); return done();
    }
    case "buy":
      if (x.a === "yes") {
        if (x.build) return "第一次到只能买地，下次走到才能盖"; if (P.cash < d.price) return "现金不够"; coin(s, by, -d.price, "land"); s.props[d.tile] = { owner: by, lv: 0 }; P.coupon = false;
        ev(s, "buy", { p: by, tile: d.tile, n: d.price, text: `买下${TILES[d.tile].name}，${d.price} 元` }); stat(P, "bought"); return done();
      }
      return done();
    case "rent":
      if (x.a === "free") { if (!swapKeep(P, "free")) return "没有免租卡"; ev(s, "note", { p: by, text: `免租卡，省下 ${d.amount} 元` }); return done(); }
      if (x.a === "buy") { if (P.cash < d.buyout) return "现金不够"; if (!swapKeep(P, "buy")) return "没有购地卡"; const o = s.props[d.tile].owner; coin(s, by, -d.buyout, "land", o); gain(s, o, d.buyout, "sold", by); give(s, d.tile, by); ev(s, "buy", { p: by, from: o, tile: d.tile, n: d.buyout, text: `购地卡，${d.buyout} 元买下${TILES[d.tile].name}` }); return done(); }
      s.pend = null; payRent(s, d.tile, d.amount, d.nights); run(s); return null;
    case "chance": { const o = CHANCES[d.idx].options[x.i]; if (!o) return "选一个"; if (o.fx.cash && o.fx.cash < 0 && P.cash < -o.fx.cash) return "现金不够"; s.pend = null; ev(s, "chance", { p: by, text: o.text }); fx(s, by, o.fx); run(s); return null; }
    case "magic": {
      const m = MAGICS.find((q) => q.id === x.id && d.ids.includes(q.id)); const T = s.players[x.to]; if (!m || !T || T.out) return "选一个效果和一个人"; s.pend = null; ev(s, "magic", { p: by, to: x.to, text: `让 P${x.to} ${m.text}` });
      if (m.bad && x.to !== by && T.pet?.id === "dog") { T.pet = null; ev(s, "shield", { p: x.to, text: "守护犬挡下来，然后跑掉了" }); run(s); return null; }
      fx(s, x.to, ({ pay: { cash: -500 }, bad: { god: "bad" }, lose: { loseCard: 1 }, treat: { toEach: 150 }, pt: { pt: -30 }, cash: { cash: 500 }, good: { god: "good" }, card: { card: 1 }, home: { toBank: true } } as Record<string, Fx>)[m.id]); run(s); return null;
    }
    case "metro": if (x.to) { if (!d.options.includes(x.to)) return "没有这一站"; if (P.cash < RULES.metro) return "现金不够"; coin(s, by, -RULES.metro, "metro"); P.pos = x.to; P.via = "small"; ev(s, "jump", { p: by, tile: x.to, text: `坐地铁到${near(x.to)}` }); } return done();
    case "task": { const T = TASKS.find((t) => t.id === x.id); if (x.id && (!T || !d.ids.includes(x.id))) return "没有这个任务"; if (T) { P.task = { id: T.id, base: P.stat[T.key] ?? 0, left: T.turns + 1 }; ev(s, "note", { p: by, text: `接下任务：${T.turns} 回合内${T.text}` }); } return done(); }
    case "lotto": if (x.n) { if (!(x.n >= 1 && x.n <= RULES.lotto.numbers)) return "号码不对"; if (s.players.some((q) => q.lotto.includes(x.n))) return "这个号码被买走了"; if (P.cash < RULES.lotto.price) return "现金不够"; coin(s, by, -RULES.lotto.price, "lotto"); s.pool += RULES.lotto.price; P.lotto.push(x.n); ev(s, "note", { p: by, text: `买了乐透 ${x.n} 号` }); } return done();
    case "stake": {
      if (x.a === "horse") { s.pend = null; s.todo.push({ t: "pend", pend: { k: "horse", p: -1, odds: some(s, [0, 1, 2, 3, 4], 5), got: {} } }); ev(s, "note", { p: by, text: "开了一场赛马，大家都来押" }); run(s); return null; }
      if (!x.stake) return done(); if (![20, 40].includes(x.stake) || P.pt < x.stake) return "点券不够"; P.pt -= x.stake; const b = (s.pend = { k: "bj", p: by, stake: x.stake, me: [draw21(s), draw21(s)], house: [draw21(s)] }); return hand(b.me) === 21 ? bjEnd(s, by) : null;
    }
    case "bj": if (x.a === "hit") { d.me.push(draw21(s)); if (hand(d.me) >= 21) return bjEnd(s, by); return null; } return bjEnd(s, by);
    case "horse": {
      const h = x.h ?? 0, n = x.n ?? 0; if (!(h >= 0 && h < 5) || ![0, 10, 20].includes(n) || P.pt < n) return "点券不够"; d.got[by] = [h, n]; P.pt -= n; if (waiting(s).length) return null;
      let r = rnd(s) * 100, w = 0; for (; w < 4; w++) { r -= HORSES[d.odds[w]].chance; if (r < 0) break; } const win: Record<number, number> = {};
      for (const [p, [h, n]] of Object.entries(d.got)) { const g = h === w ? Math.round(n * HORSES[d.odds[w]].pay) : 0; win[+p] = g; s.players[+p].pt += g; if (g > n) stat(s.players[+p], "bjWin", g - n); }
      ev(s, "horse", { win: w, odds: d.odds, bets: d.got, prize: win, text: `赛马结束，${HORSE_NAMES[w]}第一` }); return done();
    }
    case "duel": {
      const O = s.players[x.to], kind = (x.stake ?? "prize") as Stake; if (x.to === by || !O || O.out) return "选一个对手"; const k: StakeInfo = { kind };
      if (kind === "pt" && Math.min(P.pt, O.pt) < RULES.duelPt) return "有人点券不够"; if (kind === "card" && !(P.cards.length && O.cards.length)) return "有人没有道具"; if (kind === "cash" && Math.min(P.cash, O.cash) < RULES.duelCash) return "有人现金不够";
      if (kind === "lot") {
        const a = s.props[x.mine], b = s.props[x.tile]; if (a?.owner !== by || b?.owner !== x.to || !free(s, x.mine) || !free(s, x.tile) || Math.abs(lotValue(s, x.mine) - lotValue(s, x.tile)) > 800) return "选两块现值相差 800 以内的地"; k.mine = x.mine; k.theirs = x.tile;
        s.pend = null; s.todo.push({ t: "pend", pend: { k: "wager", p: x.to, from: by, stake: k } }); ev(s, "note", { p: by, text: `想和 P${x.to} 赌地：${TILES[x.mine].name}对${TILES[x.tile].name}` }); run(s); return null;
      }
      s.pend = null; startMini(s, "duel", [by, x.to], { stake: k }); run(s); return null;
    }
    case "wager": s.pend = null; if (x.a !== "yes") ev(s, "note", { p: by, text: "不肯赌地，改成普通决斗" }); startMini(s, "duel", [d.from, by], { stake: x.a === "yes" ? d.stake : { kind: "prize" } }); run(s); return null;
    case "deal": {
      const B = s.players[d.from]; if (x.a === "yes" && B.cash >= d.price && s.props[d.tile]?.owner === by && !s.props[d.tile].mort) { coin(s, d.from, -d.price, "land", by); gain(s, by, d.price, "sold", d.from); give(s, d.tile, d.from); stat(B, "deals"); ev(s, "buy", { p: d.from, from: by, tile: d.tile, n: d.price, text: `谈成了，${d.price} 元买下${TILES[d.tile].name}` }); }
      else ev(s, "note", { p: by, text: x.a === "yes" ? "想卖，但对方钱不够了" : "没答应" }); return done();
    }
    case "lend": {
      const B = s.players[d.from]; if (x.a === "yes") { if (P.cash < d.n) return "现金不够"; coin(s, by, -d.n, "debt", d.from); coin(s, d.from, d.n, "debt", by); s.debts.push({ from: d.from, to: by, due: Math.round(d.n * (1 + d.rate)), left: RULES.friendLoan.rounds }); ev(s, "note", { p: by, text: `借给 P${d.from} ${d.n} 元，${RULES.friendLoan.rounds} 轮后还 ${Math.round(d.n * (1 + d.rate))}` }); }
      else ev(s, "note", { p: by, text: "没借" }); return done();
    }
    case "react": return react(s, by, x, d);
    case "guess": {
      if (x.to !== undefined && s.players[x.to]) { if (x.to === d.by) { const a = pay(s, d.by, RULES.guess, by, "guess"); ev(s, "note", { p: by, text: `猜对了，是 P${d.by} 干的，拿到 ${a} 元赔偿` }); } else ev(s, "note", { p: by, text: `猜是 P${x.to}，猜错了` }); } return done();
    }
    case "vote": {
      const O = s.players[x.to]; if (!O || O.out) return "选一个人"; d.got[by] = x.to; if (waiting(s).length) return null; const l = alive(s), n = (p: number) => Object.values(d.got).filter((v) => v === p).length, max = Math.max(...l.map(n));
      // 平票：选市长和发补助给落后的人，交税给领先的人
      const tie = ranks(s).filter((p) => n(p) === max), w = d.kind === "tax" ? tie[0] : tie.at(-1)!; s.pend = null;
      if (d.kind === "mayor") { s.mayor = w; ev(s, "vote", { p: w, votes: d.got, text: `${max} 票当选市长` }); s.todo.push({ t: "pend", pend: { k: "policy", p: w, ids: some(s, POLICIES, 3).map((q) => q.id) } }); }
      else if (d.kind === "tax") { const a = pay(s, w, 600, "pool", "event"); ev(s, "vote", { p: w, votes: d.got, text: `得 ${max} 票，交税 ${a} 元` }); } else { gain(s, w, 600, "event"); ev(s, "vote", { p: w, votes: d.got, text: `得 ${max} 票，领补助 600 元` }); }
      run(s); return null;
    }
    case "policy": {
      const Q = POLICIES.find((q) => q.id === x.id && d.ids.includes(q.id)); if (!Q) return "选一条"; let extra = ""; const r = ranks(s);
      switch (Q.id) {
        case "rent": s.city = { mul: 1.2, left: 2 }; break; case "cheap": s.cheap = 2; break; case "gift": alive(s).forEach((p) => (s.players[p].pt += 25)); break; case "poor": r.slice(-2).forEach((p) => gain(s, p, 600, "event")); break;
        case "rich": pay(s, r[0], 600, "pool", "event"); break; case "cut": extra = openCut(s); break; case "sale": s.sale = 3; break; case "calm": s.blocks = {}; s.npcs = {}; break;
      }
      ev(s, "policy", { p: by, id: Q.id, extra, text: `市长令：${Q.name}，${Q.text}` }); return done();
    }
    case "fund": {
      const yes = !!x.yes; if (yes && P.cash < RULES.fund.in) return "现金不够"; if (yes) coin(s, by, -RULES.fund.in, "fund"); d.got[by] = +yes; if (waiting(s).length) return null; const w = Object.keys(d.got).filter((p) => d.got[+p]).map(Number), ok = w.length * 2 > alive(s).length;
      w.forEach((p) => { coin(s, p, ok ? RULES.fund.out : RULES.fund.back, "fund"); }); ev(s, "fund", { who: w, ok, text: w.length ? (ok ? `集体投资成功，出钱的人各拿回 ${RULES.fund.out} 元` : `集体投资人数不够，出钱的人只退 ${RULES.fund.back} 元`) : "没人投资" }); return done();
    }
    case "gala": {
      const v = Math.floor(Number(x.n) || 0); if (v < 0 || v > RULES.show.give || v > P.cash) return "捐不了这么多"; d.got[by] = v; if (waiting(s).length) return null;
      const r = ranks(s), l = alive(s).sort((a, b) => d.got[b] - d.got[a] || r.indexOf(b) - r.indexOf(a)), w = l[0], sum = l.reduce((a, i) => a + d.got[i], 0), to = r.filter((i) => i !== w).at(-1)!;
      if (!sum) { ev(s, "gala", { got: d.got, text: "慈善晚会没人捐钱" }); return done(); } for (const i of l) coin(s, i, -d.got[i], "gala", to); gain(s, to, sum, "gala");
      ev(s, "gala", { p: w, got: d.got, text: `捐得最多。${l.map((i) => `P${i} 捐 ${d.got[i]}`).join("，")}。${sum} 元都给 P${to}` }); setGod(s, w, pick(s, goods)); addCard(s, w); return done();
    }
    case "mini": {
      if (d.who.includes(by)) { if (x.a !== "score") return "先把小游戏比完"; let v = Number(x.score); if (!Number.isFinite(v)) v = 0; if (d.game === "sealed") v = Math.max(0, Math.min(P.pt, Math.floor(v))); d.got[by] = v; } else { if (!d.who.includes(x.bet)) return "选一个人"; d.bets[by] = x.bet; }
      if (waiting(s).length) return null; miniEnd(s, d); return done();
    }
    case "auction": {
      const b = Math.floor(Number(x.bid) || 0); if (b < 0 || b > P.cash || (b > 0 && b < (d.min ?? 0))) return "出价不对"; d.got[by] = b; if (waiting(s).length) return null;
      const r = ranks(s), o = Object.keys(d.got).map(Number).sort((a, c) => d.got[c] - d.got[a] || r.indexOf(c) - r.indexOf(a)), w = o[0], bid = Math.min(d.got[w], s.players[w].cash);
      if (bid > 0) { coin(s, w, -bid, "land", d.from !== undefined ? d.by! : -1); if (d.from !== undefined) { gain(s, d.by!, bid, "hammer"); give(s, d.tile, w); } else s.props[d.tile] = { owner: w, lv: 0 }; ev(s, "auction", { p: w, tile: d.tile, n: bid, bids: d.got, text: `${bid} 元拍下${TILES[d.tile].name}` }); } else { if (d.from !== undefined) delete s.props[d.tile]; ev(s, "auction", { tile: d.tile, bids: d.got, text: d.from !== undefined ? `没人出价，${TILES[d.tile].name}变成无主的地` : "没人出价" }); } return done();
    }
    default: return "没有这个操作";
  }
}
/** 地换主人，体验卡作废。 */
function give(s: State, t: TileId, to: number) { s.props[t].owner = to; delete s.props[t].guest; }
const near = (t: TileId) => { const a = [...TILES[t].next, ...TILES[t].prev].map((x) => STREETS[TILES[x].street]?.name).filter(Boolean); return `${a[0] ?? ""}站`; };
export const stationName = near;
function offerLot(s: State, by: number, x: Action): string | null {
  const P = s.players[by], d = s.pend!, mine = s.cur === by, q = s.props[x.tile]; if (mine ? s.offered : P.stat.offerRound === s.round + 1) return "每轮只能谈一次"; if (!q || q.owner === by) return "要选别人的地"; if (!free(s, x.tile)) return "这块地现在不能谈"; if (P.stuck || s.players[q.owner].stuck) return "坐牢、住院和旅游时不能谈生意";
  if (!Number.isInteger(x.price) || x.price <= 0 || x.price > P.cash) return "出价不对"; if (mine) s.offered = true; P.stat.offerRound = s.round + 1;
  s.todo.push({ t: "pend", pend: d }); s.pend = { k: "deal", p: q.owner, from: by, tile: x.tile, price: x.price }; ev(s, "offer", { p: by, to: q.owner, tile: x.tile, n: x.price, text: `出 ${x.price} 元想买${TILES[x.tile].name}` }); return null;
}
function act(s: State, by: number, x: Action, d: Pend): string | null {
  const P = s.players[by];
  switch (x.a) {
    case "vehicle": {
      const v = VEHICLES.find((item) => item.id === x.id);
      if (!v) return "没有这种车";
      const error = vehicleError(s, by, v);
      if (error) return error;
      P.pt -= v.cost;
      s.vehicleBought = true;
      ev(s, "note", { p: by, text: `花 ${v.cost} 点券${v.car ? "买下" : "搭乘"}${v.name}` });
      if (v.car) P.car = v.car;
      else { s.pend = null; roll(s, by, 1, v.faces); run(s); }
      return null;
    }
    case "roll": if (!P.turtle && !P.stay && (!Number.isInteger(x.dice) || x.dice < 1 || x.dice > maxDice(P))) return "骰子数不对"; s.pend = null; roll(s, by, x.dice); run(s); return null;
    case "borrow": {
      if (s.asked) return "每回合只能借一次"; const L = s.players[x.to], F = RULES.friendLoan; if (!L || L.out || x.to === by) return "选一个人"; if (![500, 1000, 2000].includes(x.n) || !F.rates.includes(x.rate)) return "数目不对"; if (s.debts.some((q) => q.from === by)) return "先还清上一笔"; if (L.cash < x.n) return "对方没这么多现金";
      s.asked = true; s.todo.push({ t: "pend", pend: d }); s.pend = { k: "lend", p: x.to, from: by, n: x.n, rate: x.rate }; ev(s, "note", { p: by, text: `想向 P${x.to} 借 ${x.n} 元` }); return null;
    }
    case "last": { const M = MINIS.find((m) => m.id === x.game); if (!canLast(s, by)) return "现在不能用绝境挑战"; if (!M || !M.all || M.id === "sealed") return "选一个小游戏"; P.last = true; ev(s, "note", { p: by, text: `发起绝境挑战：${M.name}` }); s.todo.push({ t: "pend", pend: d }); startMini(s, "all", undefined, { hero: by, game: M.id }); s.pend = null; run(s); return null; }
    case "card": { const e = useCard(s, by, x); if (e) return e; if (s.pend === d && P.stuck > 0) s.pend = null; if (!s.pend) run(s); return null; }
  }
  return "没有这个操作";
}
/** 这个小游戏各名次拿多少点券 */
export const miniPay = (id: MiniId, all: boolean) => (all ? RULES.miniAll : RULES.miniDuel)[MINIS.find((m) => m.id === id)!.size - 1];
function miniEnd(s: State, d: Extract<Pend, { k: "mini" }>) {
  const pay4 = miniPay(d.game, true), pay2 = miniPay(d.game, false);
  const poor = ranks(s), o = [...d.who].sort((a, b) => d.got[b] - d.got[a] || (d.game === "sealed" ? poor.indexOf(b) - poor.indexOf(a) : 0)), pr: Record<number, number> = {}, cash: Record<number, number> = {}, tie = d.got[o[0]] === d.got[o[1]]; let note = "";
  if (d.game === "sealed") { const w = o[0]; o.forEach((q) => (pr[q] = 12)); if (d.got[w] > 0) { pr[w] = -d.got[w]; note = `P${w} 花 ${d.got[w]} 点券拿走${CARD[d.prize!].name}`; } }
  // 合作还是背叛：得几分就拿几点券，不看名次，不然背叛稳赢，没人会合作
  else if (d.game === "betray") o.forEach((q) => (pr[q] = Math.max(0, Math.min(RULES.betrayMax, Math.round(d.got[q])))));
  else if (d.all && d.who.length > 2) o.forEach((q) => { const r = o.filter((z) => d.got[z] > d.got[q]).length; pr[q] = r < 3 && r < d.who.length - 1 ? pay4[r] : pay4[3]; });
  else o.forEach((q, i) => (pr[q] = tie ? (pay2[0] + pay2[1]) / 2 : pay2[i]));
  for (const q of o) { s.players[q].pt += pr[q]; stat(s.players[q], "ptMini", pr[q]); } if (d.game === "sealed" && d.got[o[0]] > 0) addCard(s, o[0], d.prize);
  if (!tie) { stat(s.players[o[0]], "miniWin"); for (const [q, b] of Object.entries(d.bets)) if (b === o[0]) { pr[+q] = RULES.betPrize; s.players[+q].pt += RULES.betPrize; } }
  // 并列的人把占到的几个名次的奖金加起来平分，不看座位先后
  if (d.grand) o.forEach((q) => { const up = o.filter((z) => d.got[z] > d.got[q]).length, same = o.filter((z) => d.got[z] === d.got[q]).length, n = round10(d.grand! * RULES.grand.split.slice(up, up + same).reduce((a, b) => a + b, 0) / same); if (n > 0) { cash[q] = n; gain(s, q, n, "grand"); } });
  if (d.hero !== undefined) { if (o[0] === d.hero && !tie) { gain(s, d.hero, RULES.last.cash, "last"); s.players[d.hero].pt += RULES.last.pt; note = `P${d.hero} 绝境挑战成功，多拿 ${RULES.last.cash} 元和 ${RULES.last.pt} 点券`; } else note = `P${d.hero} 绝境挑战没成功`; }
  const [w, l] = o, W = s.players[w], L = s.players[l], k = d.stake; if (k && k.kind !== "prize") {
    if (tie) note = "平手，赌注退回";
    else if (k.kind === "pt") { const a = Math.min(RULES.duelPt, L.pt); L.pt -= a; W.pt += a; note = `P${w} 赢走 ${a} 点券`; }
    else if (k.kind === "cash") { const a = pay(s, l, RULES.duelCash, w, "duel"); note = `P${w} 赢走 ${a} 元`; }
    else if (k.kind === "card" && L.cards.length) { const c = L.cards.splice(Math.floor(rnd(s) * L.cards.length), 1)[0]; addCard(s, w, c); note = `P${w} 抽走一张${CARD[c].name}`; }
    else if (k.kind === "lot") { const t = [k.mine!, k.theirs!].find((t) => s.props[t]?.owner === l); if (t) { give(s, t, w); note = `P${w} 赢下${TILES[t].name}`; } }
  }
  ev(s, "mini", { game: d.game, rank: o, prize: pr, cash, scores: d.got, bets: d.bets, note, all: d.all });
}
function bjEnd(s: State, p: number) { const d = s.pend as Extract<Pend, { k: "bj" }>, me = hand(d.me); while (me <= 21 && hand(d.house) < 17) d.house.push(draw21(s)); const h = hand(d.house); const win = me <= 21 && (h > 21 || me > h), tie = me <= 21 && me === h; if (win) { s.players[p].pt += d.stake * 2; stat(s.players[p], "bjWin", d.stake); } else if (tie) s.players[p].pt += d.stake; ev(s, "bj", { p, me: d.me, house: d.house, win, tie, text: `${me} 点对 ${h} 点，${win ? `赢 ${d.stake} 点券` : tie ? "平手" : `输 ${d.stake} 点券`}` }); s.pend = null; run(s); return null; }

/* ---------- 道具 ---------- */
/** 飞弹炸到的格子：目标和前后各一格。 */
export const blast = (t: TileId) => [...new Set([t, ...TILES[t].next, ...TILES[t].prev])];
/** 对着人来的道具可以被挡、弹、转；返回受害人，没有就是 -1。 */
function victimOf(s: State, p: number, id: CardId, x: Action) { const C = CARD[id]; if (!C.hostile) return -1; const v = ["player", "anyone", "warp"].includes(C.target) ? x.to : C.target === "foe" || C.target === "land" || C.target === "here" ? s.props[x.tile].owner : -1; return v === p ? -1 : v; }
/** 挡得住但弹不回去的道具：换位、均富、均贫、换地换屋、传送、拍卖、体验、送神。 */
const BOUNCE = new Set<CardId>(["skim", "toss", "turtle", "bomb", "rob", "tax", "frame", "turn", "stay", "sleep", "wreck", "monster"]);
const tallest = (s: State, p: number) => owned(s, p).filter((t) => s.props[t].lv > 0 || s.props[t].type === "chain").sort((a, b) => lotValue(s, b) - lotValue(s, a))[0];
/** 能替死的人：不是出手的人，也不是自己。 */
export const scapegoats = (s: State, d: Extract<Pend, { k: "react" }>) => alive(s).filter((i) => i !== d.by && i !== d.p);

function useCard(s: State, p: number, x: Action): string | null {
  const id = x.card as CardId, P = s.players[p]; if (CARD[id]?.target === "here") x = { ...x, tile: P.pos }; const i = P.cards.indexOf(id); if (i < 0) return "没有这张道具"; if (!cardPlayable(s, p, id)) return "现在不能用"; const C = CARD[id], O = s.players[x.to], q = s.props[x.tile], m = s.props[x.mine];
  switch (C.target) {
    case "player": if (!O || O.out || x.to === p) return "选一名对手"; break; case "anyone": if (!O || O.out) return "选一个人"; break;
    case "warp": if (!O || O.out || !mapOf(s).tiles.includes(x.tile) || x.tile === mapOf(s).start) return "选一个人和一个格子（不能是银行）"; break;
    case "own": if (!canBuild(s, p, x.tile)) return "选一块自己能加盖的地"; if (badType(s, x.tile, x.type)) return "先选建筑"; break;
    case "here": if (id === "remodel" && q.owner === p && TILES[x.tile].kind === "big" && (!BIG[x.type as BigType] || x.type === q.type || x.type === "park")) return "选新用途"; break;
    case "foe": if (!(q && q.owner !== p && (q.lv > 0 || q.type === "chain"))) return "选一块别人有楼的地"; if (id === "guest" && q.mort) return "这块地抵押着"; break;
    case "near": if (!inReach(s, p, id).includes(x.tile)) return "放在前后够得到的空格"; break;
    case "street": if (!mapOf(s).streets.includes(x.street)) return "选一条街"; break; case "company": if (!COMPANIES[x.co]) return "选一家公司"; break; case "steps": if (!(x.n >= 1 && x.n <= 6)) return "选 1 到 6 步"; break;
    case "land": {
      if (!(q && m && m.owner === p && q.owner !== p && !m.mort && !q.mort)) return "选自己和别人各一块没抵押的地";
      if (id === "trade" ? Math.abs(TILES[x.tile].price - TILES[x.mine].price) > 500 : TILES[x.tile].kind === "big" || TILES[x.mine].kind === "big" || q.type || m.type || Math.abs(q.lv - m.lv) > 2 || q.lv === m.lv) return id === "trade" ? "地价最多差 500" : "只能换普通楼，层数最多差 2"; break;
    }
  }
  if (C.target === "player") { const e = barred(s, p, id, x.to); if (e) return e; }
  if (id === "skim" && O.dep < 4) return "他没有存款"; if (id === "toss" && O.stuck) return "他正停着，送不走";
  if (id === "ally" && allied(s, p, x.to)) return "已经是盟友了"; if (id === "copy" && !O.cards.some((c) => c !== "copy")) return "他没有能复制的道具"; if (id === "bounty" && s.bounty.some((b) => b.on === x.to)) return "他身上已经有赏金";
  P.cards.splice(i, 1); stat(P, "cards"); const v = victimOf(s, p, id, x), secret = !!C.anon && v >= 0 && alive(s).length > 2;
  ev(s, "use", { ...(secret ? {} : { p }), card: id, to: x.to, tile: x.tile, street: x.street, co: x.co, text: secret ? `有人匿名使用${C.name}` : `使用${C.name}` });
  if (v < 0) { strike(s, p, id, x); return null; }
  const V = s.players[v]; stat(V, "hit"); if (V.pet?.id === "dog") { V.pet = null; ev(s, "shield", { p: v, text: "守护犬挡下来，然后跑掉了" }); return null; }
  const options = V.stuck > 0 ? [] : (["shield", ...(BOUNCE.has(id) ? ["mirror", ...(alive(s).length > 2 ? ["blame"] : [])] : [])] as CardId[]).filter((c) => V.cards.includes(c));
  if (options.length) { s.todo.push({ t: "pend", pend: s.pend! }); s.pend = { k: "react", p: v, by: p, card: id, x: { ...x }, options }; return null; }
  if (!hit(s, p, v, id, x) && secret) accuse(s, v, p, id); return null;
}
/** 匿名道具打中以后，被害人猜一次是谁。 */
function accuse(s: State, v: number, by: number, card: CardId) { if (s.players[v].out) return; if (s.pend) s.todo.push({ t: "pend", pend: s.pend }); s.pend = { k: "guess", p: v, by, card }; }
function hit(s: State, p: number, v: number, id: CardId, x: Action, bounced = false) { claim(s, p, v); return strike(s, p, id, x, bounced); }
function react(s: State, by: number, x: Action, d: Extract<Pend, { k: "react" }>): string | null {
  const c = x.use as CardId | undefined, secret = !!CARD[d.card].anon && alive(s).length > 2; if (c && !d.options.includes(c)) return "没有这张道具"; if (c === "blame" && !scapegoats(s, d).includes(x.to)) return "选一个替你挨的人";
  s.pend = null; if (c) swapKeep(s.players[by], c);
  const aim = (to: number): Action | null => { if (CARD[d.card].target !== "foe") return { ...d.x, to }; const tile = tallest(s, to); return tile ? { ...d.x, tile } : null; };
  if (!c) { if (!hit(s, d.by, by, d.card, d.x) && secret) accuse(s, by, d.by, d.card); }
  else if (c === "shield") ev(s, "shield", { p: by, text: "护身符挡下来了" });
  else if (c === "mirror") { ev(s, "shield", { p: by, text: `反弹镜，${CARD[d.card].name}弹了回去` }); const y = aim(d.by); if (y) hit(s, by, d.by, d.card, y, true); }
  else { ev(s, "shield", { p: by, text: `嫁祸给 P${x.to}` }); const y = aim(x.to); if (y) hit(s, by, x.to, d.card, y); }
  run(s); return null;
}
/** 让一个人梦游 2 回合。正在自己回合里的人，从下回合开始算。 */
function doze(s: State, p: number) { s.players[p].sleep = p === s.cur ? 3 : 2; }
/** 复仇卡：v 被 by 害了，手里有就自动用掉，让 by 受同样的罚。用掉了返回真。罚的时候不再触发别人的复仇卡，免得没完没了。 */
function avenge(s: State, v: number, by: number, f: () => void): boolean {
  const A = s.players[by]; if (!A || by === v || A.out || A.stuck > 0 || (s.mode.team && teamOf(s, by) === teamOf(s, v)) || !swapKeep(s.players[v], "revenge")) return false;
  ev(s, "shield", { p: v, text: `的复仇卡生效，P${by} 一起受罚` }); f(); return true;
}
/** 道具真正生效。返回真：匿名的人已经被复仇卡揭穿，不用再猜。走到这里都已经检查过能用。 */
function strike(s: State, p: number, id: CardId, x: Action, bounced = false): boolean {
  const P = s.players[p], O = s.players[x.to], q = s.props[x.tile], m = s.props[x.mine];
  switch (id) {
    case "remote": s.steps = x.n; s.lastDice = [x.n]; P.turtle = Math.max(0, P.turtle - 1); P.stay = false; ev(s, "roll", { p, dice: [x.n], n: x.n }); s.todo.push({ t: "step", left: x.n }); s.pend = null; break;
    case "moto": P.car = 2; break; case "car": P.car = 3; break; case "truck": P.truck = 3; break; case "turtle": O.turtle = 3; break; case "sleep": doze(s, x.to); avenge(s, x.to, bounced ? -1 : p, () => doze(s, p)); break; case "turn": O.back = !O.back; break;
    case "stay": if (x.to === p) { s.steps = 0; s.lastDice = []; s.todo.push({ t: "land" }); s.pend = null; } else O.stay = true; break;
    case "swap": { const a = P.pos, v = P.via, n = P.since; P.pos = O.pos; P.via = O.via; P.since = O.since; O.pos = a; O.via = v; O.since = n; ev(s, "jump", { p, tile: P.pos, text: `和 P${x.to} 换了位置` }); break; }
    case "warp": O.pos = x.tile; O.where = null; O.stuck = 0; O.via = "small"; ev(s, "jump", { p: x.to, tile: x.tile, text: `被传送到${TILES[x.tile].name}` }); break;
    case "block": case "mine": s.blocks[x.tile] = id; (s.laid ??= {})[x.tile] = p; if (id === "block" && P.role === "cowboy" && rnd(s) < RULES.lasso) { P.cards.push("block"); ev(s, "note", { p, text: "把路障又套了回来，还能再放一次" }); } break; case "bomb": O.bomb = RULES.bombSteps; O.bombBy = p; break;
    case "missile": { const l = blast(x.tile).filter((t) => t !== mapOf(s).start); for (const t of l) { hitLot(s, t); delete s.blocks[t]; delete s.npcs[t]; } for (const i of alive(s)) if (i !== p && l.includes(s.players[i].pos)) { claim(s, p, i); stat(s.players[i], "hit"); if (sendTo(s, i, "hosp", RULES.days.blast, false, "被导弹炸到")) avenge(s, i, p, () => sendTo(s, p, "hosp", RULES.days.blast, false, "被复仇卡拉下水")); } break; }
    case "doll": { const l = sweepable(s, p), got = l.flatMap((t) => [s.blocks[t] ? (s.blocks[t] === "mine" ? "地雷" : "路障") : "", s.gods[t] ? GOD[s.gods[t]].name : "", s.npcs[t] ? NPC[s.npcs[t]].name : ""]).filter(Boolean); if (P.bomb) got.push("身上的炸弹"); for (const t of l) { delete s.blocks[t]; delete s.npcs[t]; delete s.gods[t]; } P.bomb = 0; ev(s, "note", { p, text: got.length ? `清走了${got.join("、")}` : "前方 10 格没有要清的东西" }); if (P.role === "tinker") addCard(s, p); break; }
    case "build": raiseLot(s, x.tile, x.type); break; case "wreck": hitLot(s, x.tile); break; case "monster": hitLot(s, x.tile, 2); break;
    case "angel": STREETS[x.street].tiles.forEach((t) => raiseLot(s, t)); break; case "devil": STREETS[x.street].tiles.forEach((t) => hitLot(s, t)); break;
    case "trade": { const o = q.owner; give(s, x.tile, p); give(s, x.mine, o); break; } case "house": { const l = q.lv; q.lv = m.lv; m.lv = l; break; }
    case "remodel": if (q.owner !== p) q.type = "park"; else if (TILES[x.tile].kind === "big") { if (q.type === "park" || q.type === "gas") q.lv = 1; q.type = x.type; } else if (q.type === "chain") { delete q.type; q.lv = 1; } else { q.type = "chain"; q.lv = 0; } ev(s, "note", { p, text: `把${TILES[x.tile].name}改成${q.type === "chain" ? `连锁店，现在有 ${chains(s, p)} 间` : q.type ? BIG[q.type].name : "一层楼"}` }); break; case "hammer": if (s.pend) s.todo.push({ t: "pend", pend: s.pend }); s.pend = { k: "auction", p: -1, tile: x.tile, from: q.owner, by: p, min: round10(lotValue(s, x.tile) * 0.7), got: {} }; break; case "guest": q.guest = { p, left: 3 }; break;
    case "raise": s.raise[x.street] = 4; break; case "seal": s.seal[x.street] = 3; break;
    case "rob": if (O.cards.length && P.cards.length < handCap(P)) { const c = O.cards.splice(Math.floor(rnd(s) * O.cards.length), 1)[0]; P.cards.push(c); ev(s, "card", { p, card: c, text: `抢到${CARD[c].name}` }); } break;
    case "copy": addCard(s, p, pick(s, O.cards.filter((c) => c !== "copy"))); break;
    case "tax": { const a = pay(s, x.to, round10(O.cash * 0.2), p, "tax"); ev(s, "note", { p: x.to, text: `被查税，交给 P${p} ${a} 元` }); break; }
    case "even": { const l = alive(s), sum = l.reduce((a, i) => a + s.players[i].cash, 0), a = Math.floor(sum / l.length); for (const i of l) coin(s, i, a - s.players[i].cash, "even"); coin(s, p, sum - a * l.length, "even"); ev(s, "note", { text: `所有人平分现金，每人 ${a} 元` }); break; }
    case "frame": return sendTo(s, x.to, "jail", RULES.days.frame, false, "中了陷害卡") && avenge(s, x.to, bounced ? -1 : p, () => sendTo(s, p, "jail", RULES.days.frame, false, "被复仇卡拉下水")); case "ally": s.allies.push({ a: p, b: x.to, left: 4 }); break; case "bounty": coin(s, p, -RULES.bountyCard, "bounty", x.to); s.bounty.push({ on: x.to, by: p, n: RULES.bountyCard }); break;
    case "halve": { const sum = P.cash + O.cash, a = Math.floor(sum / 2), was = O.cash; coin(s, x.to, a - was, "even", p); coin(s, p, sum - a - P.cash, "even", x.to); ev(s, "note", { p: x.to, text: `和 P${p} 平分现金，${a < was ? "少" : "多"}了 ${Math.abs(a - was)} 元` }); break; }
    case "skim": { const a = Math.floor(O.dep * RULES.skim); O.dep -= a; gain(s, p, a, "skim", x.to); ev(s, "note", { p: x.to, text: a ? `的存款被拿走 ${a} 元，归 P${p}` : "没有存款，什么也没拿到" }); break; }
    case "toss": { if (O.stuck) { ev(s, "note", { p: x.to, text: "正停着，送不走" }); break; } const t = pick(s, mapOf(s).tiles.filter((t) => t !== mapOf(s).start && t !== O.pos)); O.pos = t; O.where = null; O.via = "small"; O.stay = true; ev(s, "jump", { p: x.to, tile: t, text: `被送到${TILES[t].name}，下回合在这里停一次` }); break; }
    case "undo": { const r = P.regret!; P.regret = null; if (r.cash) gain(s, p, r.cash, "undo"); if (r.tile) raiseLot(s, r.tile); ev(s, "note", { p, text: r.text }); break; }
    case "trap": P.trap = true; break; case "coupon": P.coupon = true; break; case "gift": alive(s).forEach((i) => gain(s, i, i === p ? 600 : 300, "event")); break;
    case "send": if (P.bomb) { O.bomb = P.bomb; O.bombBy = P.bombBy; P.bomb = 0; } else if (P.god) { const g = P.god; P.god = null; setGod(s, x.to, g.id, g.left, false); } break;
    case "invite": { const t = nearGod(s, p)!, g = s.gods[t]; delete s.gods[t]; setGod(s, p, g); break; } case "red": fix(s, x.co, 1); break; case "black": fix(s, x.co, -1); break;
  }
  return false;
}
/** 比选择的小游戏：把大家的选择换成分数。 */
export function mindScores(game: MiniId, choice: Record<number, number>): Record<number, number> {
  const e = Object.entries(choice).map(([p, c]) => [+p, c] as const), out: Record<number, number> = {}; const cnt = (c: number) => e.filter((x) => x[1] === c).length;
  if (game === "unique") for (const [p, c] of e) out[p] = cnt(c) === 1 ? 100 - c : 0;
  if (game === "boxes") for (const [p, c] of e) out[p] = [20, 30, 45, 60][c] / cnt(c);
  // 一轮的得分，1 是合作，0 是背叛
  if (game === "betray") for (const [p, c] of e) { const f = e.find((x) => x[0] !== p)![1]; out[p] = c ? (f ? 7 : 1) : f ? 11 : 3; }
  if (game === "minor") { const a = cnt(0), b = cnt(1); for (const [p, c] of e) out[p] = a === b ? 1 : (c ? b : a) === (a && b ? Math.min(a, b) : 0) ? 2 : 0; }
  return out;
}
export const BIG_TYPES = BIGS;
