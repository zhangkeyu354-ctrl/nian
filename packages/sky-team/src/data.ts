import { SCENARIOS, type AltKey, type Mod, type Scenario } from "./scenarios.ts";
export * from "./scenarios.ts";
/** 0 机长（蓝），1 副机长（橙） */
export type Seat = 0 | 1;
export const ROLE = ["机长", "副机长"] as const;
export const FEET = [6000, 5000, 4000, 3000, 2000, 1000, 0] as const;
export const LAST = 6;
/** 高度轨：先手一直是机长、副机长轮着来。roll 是能拿重掷标记的格，fog 低能见度，bump 颠簸 */
export const ALT: Record<AltKey, { roll: number[]; fog: number[]; bump: number[] }> = {
  greenYellow: { roll: [0, 4], fog: [], bump: [] }, redBlack: { roll: [0], fog: [], bump: [] },
  A: { roll: [0, 4], fog: [2, 3, 4, 5], bump: [] }, B: { roll: [0, 4], fog: [], bump: [1, 2, 3, 4] },
  C: { roll: [0], fog: [3, 4, 5], bump: [1, 2] }, D: { roll: [0], fog: [3, 4, 6], bump: [1, 2, 3, 4] },
};
/** 风盘顺时针 20 格，从正上方数起；轴线偏几格就转几格 */
export const WIND = [3, 3, 2, 2, 1, 0, -1, -2, -2, -3, -3, -3, -2, -2, -1, 0, 1, 2, 2, 3] as const;
export const TRAFFIC = [2, 3, 3, 4, 4, 5] as const;
export const FUEL = 20, FUEL_IDLE = 6, COFFEE = 3, REROLLS = 3, SECONDS = 60;
export type Perk = "antic" | "adapt" | "master" | "sync" | "team" | "control";
export const PERKS: Record<Perk, { name: string; text: string }> = {
  antic: { name: "预判", text: "每轮先手在放第一颗骰子前，可以重掷自己的 1 颗骰子。" },
  adapt: { name: "应变", text: "每人整局一次：把自己 1 颗没放的骰子翻到背面（1 变 6，2 变 5，3 变 4）。" },
  master: { name: "精通", text: "引擎的两颗骰子点数相同，就拿 1 枚重掷标记。" },
  sync: { name: "同步", text: "每轮一次：起落架和襟翼上都有骰子时，掷交通骰，由副机长把它放到任意空位，不管颜色。" },
  team: { name: "协作", text: "每轮一次：两人各选 1 颗没放的骰子，交换点数。" },
  control: { name: "掌控", text: "轴线的两颗骰子点数相同，就拿 1 杯咖啡。" },
};
export const PERK_KEYS = Object.keys(PERKS) as Perk[];
/** 警报：封住哪些位置，谁用几点能解除（seat null 是谁都行） */
export const ALARMS: Record<number, { name: string; seat: Seat | null; stops: string }> = {
  1: { name: "专注", seat: null, stops: "focus" }, 2: { name: "刹车", seat: 1, stops: "brake" }, 3: { name: "起落架", seat: 1, stops: "gear" },
  4: { name: "襟翼", seat: 0, stops: "flap" }, 5: { name: "机长无线电", seat: 1, stops: "radio0" }, 6: { name: "副机长无线电", seat: 0, stops: "radio1" },
};
export const GEAR = [[1, 2], [3, 4], [5, 6]], FLAPS = [[1, 2], [2, 3], [4, 5], [5, 6]], BRAKES = [2, 4, 6], ICE = [2, 3, 4, 5];
const byId = new Map(SCENARIOS.map(s => [s.id, s]));
export const scenario = (id: string): Scenario => byId.get(id) ?? (() => { throw Error("没有这条航线"); })();
export const isScenario = (id: unknown): id is string => typeof id === "string" && byId.has(id);
export const has = (s: Scenario, m: Mod) => s.mods.includes(m);
/** 亚速尔没有引擎；湍流版华沙起落架放不下来；南极的风盘反装 */
export const glide = (s: Scenario) => s.air === "TER", belly = (s: Scenario) => s.air === "WAW", headwind = (s: Scenario) => s.air === "NZIR", penguins = (s: Scenario) => s.air === "NZIR" && s.box === "turbulence";
export const supply = (s: Scenario) => penguins(s) ? 6 : 12;
/** 这条航线不能选的能力：没有引擎就用不了精通，起落架卡死就触发不了同步 */
export const perksFor = (s: Scenario) => PERK_KEYS.filter(p => !(p === "master" && glide(s)) && !(p === "sync" && belly(s)));
export const COLOURS = { green: "入门", yellow: "进阶", red: "专家", black: "精英" } as const;
/** 推荐的顺序：由浅到深，先飞完基础盒，再飞重飞、赠品和湍流扩展 */
const TOUR = ["YUL-green", "HND-green", "LHR-green", "ATL-green", "OSL-green", "PRG-green", "LHR-yellow", "KUL-yellow", "ATL-yellow", "GIG-yellow", "PRG-yellow", "TGU-yellow", "KEF-yellow", "HND-red", "TGU-red", "GIG-red", "OSL-red", "PBH-red", "KUL-black", "PBH-black", "KEF-black"];
export const ROUTE: string[] = [...TOUR, ...SCENARIOS.filter(s => !TOUR.includes(s.id)).map(s => s.id)];
export const BOXES: [Scenario["box"], string][] = [["base", "基础航线"], ["rtp", "重飞航线"], ["promo", "明信片航线"], ["turbulence", "湍流航线"]];
/** 飞成一条以后接着飞哪条 */
export const nextRoute = (id: string) => ROUTE[Math.min(ROUTE.length - 1, ROUTE.indexOf(id) + 1)];
