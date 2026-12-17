// Exact editions available from the local site, independently validated by
// the server even if a browser sends its own option values.
export const siteEditions = {
  original: {
    title: "基础版",
    min: 2,
    max: 5,
    short: [2, 3],
    doubleRisk: false,
  },
  duel: { title: "独立双人版", min: 2, max: 2, short: [], doubleRisk: false },
  nsfwRules: {
    title: "56 张同规则盒 · 2024（仅规则）",
    min: 2,
    max: 5,
    short: [2, 3],
    doubleRisk: false,
  },
  party120: {
    title: "现行派对版",
    min: 2,
    max: 10,
    short: [],
    doubleRisk: false,
  },
  partySlapReverse: {
    title: "旧派对 122 · 定向与反转",
    min: 2,
    max: 10,
    short: [],
    doubleRisk: false,
  },
  partySlapNoReverse: {
    title: "旧派对 122 · 定向无反转",
    min: 2,
    max: 10,
    short: [],
    doubleRisk: false,
  },
  party122Attack: {
    title: "旧派对 122 · 顺位追加",
    min: 2,
    max: 10,
    short: [],
    doubleRisk: false,
  },
  recipe: {
    title: "灾祸配方",
    min: 2,
    max: 5,
    short: [],
    doubleRisk: false,
  },
  imploding: {
    title: "内爆扩展",
    min: 2,
    max: 6,
    short: [2, 3, 4, 5, 6],
    doubleRisk: true,
  },
  streaking: {
    title: "裸奔扩展 · 2023",
    min: 2,
    max: 5,
    short: [2, 3, 4, 5],
    doubleRisk: false,
  },
  goodEvil: {
    title: "独立善恶盒 · 2025",
    min: 2,
    max: 5,
    short: [2, 3],
    doubleRisk: false,
  },
  zombie: {
    title: "独立复归盒 · 2025",
    min: 2,
    max: 5,
    short: [],
    doubleRisk: false,
  },
  fourth: {
    title: "复归小扩 22 · 2024 基础底盒",
    min: 2,
    max: 5,
    short: [2, 3, 4],
    doubleRisk: false,
  },
  barking: {
    title: "吠叫扩展 · 2023",
    min: 2,
    max: 5,
    short: [2, 3, 4, 5],
    doubleRisk: false,
  },
} as const;
export type SiteEdition = keyof typeof siteEditions;
export const siteEditionIds = Object.keys(siteEditions) as SiteEdition[];
export const isSiteEdition = (x: unknown): x is SiteEdition =>
  typeof x === "string" && Object.hasOwn(siteEditions, x);
export const allowsSeats = (edition: SiteEdition, seats: number) => {
  const { min, max } = siteEditions[edition];
  return Number.isInteger(seats) && seats >= min && seats <= max;
};
export const allowsShort = (edition: SiteEdition, seats: number) =>
  (siteEditions[edition].short as readonly number[]).includes(seats);
export const allowsDoubleRisk = (edition: SiteEdition, seats: number) =>
  siteEditions[edition].doubleRisk && seats === 2;

export type PartySlapPrint = "partySlapReverse" | "partySlapNoReverse";
export const isSourcedSlap = (id: unknown): id is PartySlapPrint =>
  id === "partySlapReverse" || id === "partySlapNoReverse";
export const isHistoricalParty = (
  id: unknown,
): id is PartySlapPrint | "party122Attack" =>
  isSourcedSlap(id) || id === "party122Attack";

export const isSiteRevival = (id: unknown): id is "zombie" | "fourth" =>
  id === "zombie" || id === "fourth";
