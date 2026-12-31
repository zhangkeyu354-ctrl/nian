import { families, type Card, type Eid, type Family, type Level, type Seatcol, type Stage } from "./data.ts";
/** 单人故事模式「炼金术士和猫」。照英文第四版规则书第 30–32 页（PDF 第 55–57 页），裁定写在 docs/eternal-decks/规则.md。 */
export const TALE: Stage[] = ["A", "B", "C", "D", "E"];
export const TALE_LEVELS: Level[] = ["beginner", "standard", "expert"];
/** 圆片的本事。菱形数就是要花的星星点数，0 是一开始就会 */
export type Tip = "draw" | "draw2" | "rand" | "give" | "any" | "free" | "store" | "river" | "lend" | "sweep" | "down";
export interface TipInfo { k: Tip; cost: number; need?: Tip; /** 要用两枚圆片 */ two?: true; name: string }
export type Hex = "col" | "num" | "four" | "g159" | "blue" | "disc" | "yellow" | "refill" | "pick";
export const GOLEMS: { name: string; sign: string; col: Seatcol; tips: TipInfo[]; hexes: { k: Hex; name: string }[] }[] = [
  { name: "阿尔法", sign: "α", col: "R", tips: [
    { k: "draw", cost: 0, name: "从自己的牌库抽 1 张" }, { k: "draw2", cost: 1, need: "draw", name: "改成抽 2 张" }, { k: "rand", cost: 2, need: "draw2", name: "也可以从随机牌堆抽" },
    { k: "give", cost: 1, name: "送一张手牌给另一个魔像" }, { k: "free", cost: 1, name: "放一张牌，不管诅咒" }, { k: "store", cost: 1, name: "把手牌收藏到别的魔像那里" }],
  hexes: [{ k: "col", name: "做宝石时，红牌可以当任意颜色" }, { k: "num", name: "做宝石时，红牌可以当任意数字" }, { k: "four", name: "手里正好 4 张时，全部用掉可以做任意一颗宝石" }] },
  { name: "贝塔", sign: "β", col: "G", tips: [
    { k: "draw2", cost: 1, name: "从自己的牌库抽 2 张" }, { k: "give", cost: 0, name: "送一张手牌给另一个魔像" }, { k: "any", cost: 1, need: "give", name: "改成送任意几张" },
    { k: "free", cost: 1, name: "放一张牌，不管诅咒" }, { k: "river", cost: 2, name: "从河里拿一张牌" }, { k: "lend", cost: 1, two: true, name: "用两枚圆片，换给别的魔像一枚" }],
  hexes: [{ k: "g159", name: "送绿 1、5、9 不花爱心" }, { k: "blue", name: "每章开局，牌库底多两张蓝色起始牌" }, { k: "disc", name: "多一枚圆片" }] },
  { name: "伽马", sign: "γ", col: "Y", tips: [
    { k: "rand", cost: 1, name: "从随机牌堆抽 1 张" }, { k: "give", cost: 2, name: "送一张手牌给另一个魔像" }, { k: "free", cost: 0, name: "放一张牌，不管诅咒" },
    { k: "sweep", cost: 1, name: "弃掉场上最右边的一张牌" }, { k: "down", cost: 2, two: true, name: "用两枚圆片，盖着放一张手牌当稀有牌" }],
  hexes: [{ k: "yellow", name: "放黄牌不管诅咒" }, { k: "refill", name: "用两枚圆片，这一章都补到 4 张" }, { k: "pick", name: "开局前自己选来哪几个族" }] },
];
export interface Golem { dia: Partial<Record<Tip, number>>; hex: Hex[]; kept: { at: number; card: Card }[] }
/** 一章的成绩。lost 是输过几次，输两次这一章算 0 分 */
export interface Mark { star: number; heart: number; rare: number; lost: number; total: number }
export interface Tale { level: Level; /** 打到第几章，5 是全打完 */ at: number; /** 这一章输过没有 */ lost: number; /** 还没花的星星 */ stars: number; golems: Golem[]; marks: Mark[]; /** 爱猫：还没找到、在身边、用掉了 */ cat: 0 | 1 | 2; /** 伽马选了不来的那一个 */ out: Partial<Record<Family, Eid>> }
export const newTale = (level: Level): Tale => ({ level, at: 0, lost: 0, stars: 0, golems: GOLEMS.map(() => ({ dia: {}, hex: [], kept: [] })), marks: [], cat: 0, out: {} });
export const tipOf = (g: number, k: Tip) => GOLEMS[g].tips.find(t => t.k === k);
export const tipOn = (t: Tale, g: number, k: Tip) => { const x = tipOf(g, k); return !!x && (t.golems[g].dia[k] ?? 0) >= x.cost; };
/** 能不能往这个本事上填一颗星 */
export function tipWhy(t: Tale, g: number, k: Tip): string | null {
  const x = tipOf(g, k); if (!x) return "没有这个本事"; if (tipOn(t, g, k)) return "已经会了"; if (x.need && !tipOn(t, g, x.need)) return `要先学会「${tipOf(g, x.need)!.name}」`; return t.stars > 0 ? null : "没有星星了，过关才能拿到";
}
/** 前两章收藏过牌，每章能多开一项 */
export const hexLeft = (t: Tale, g: number) => t.golems[g].kept.filter(k => k.at < 2).length - t.golems[g].hex.length;
export const keptAt = (t: Tale, g: number, at = t.at) => t.golems[g].kept.find(k => k.at === at)?.card;
export const keptNumber = (t: Tale, g: number) => t.golems[g].kept.find(k => k.card.k === "n")?.card.n;
export function keepWhy(t: Tale, g: number, c: Card): string | null {
  if (c.k !== "n" && c.k !== "r") return "只能收藏数字牌和稀有牌"; if (keptAt(t, g)) return "这一章收藏过了"; const n = keptNumber(t, g); return c.k === "n" && n !== undefined && n !== c.n ? `收藏的是 ${n}，只能再收 ${n} 或者稀有牌` : null;
}
export type Improve = { type: "LIGHT"; golem: number; tip: Tip } | { type: "OPEN"; golem: number; hex: Hex } | { type: "OUT"; family: Family; e: Eid | null };
export function improve(t: Tale, m: Improve) {
  if (m.type === "OUT") { if (!t.golems[2].hex.includes("pick")) throw Error("伽马还没学会选族"); if (!["A", "C", "E"].includes(m.family)) throw Error("这一族不用选"); if (m.e === null) delete t.out[m.family]; else { if (!new RegExp(`^${m.family}[1-4]$`).test(String(m.e))) throw Error("没有这个族"); t.out[m.family] = m.e; } return; }
  const g = GOLEMS[m.golem]; if (!Number.isInteger(m.golem) || !g) throw Error("没有这个魔像");
  if (m.type === "LIGHT") { const why = tipWhy(t, m.golem, m.tip); if (why) throw Error(why); t.stars--; t.golems[m.golem].dia[m.tip] = (t.golems[m.golem].dia[m.tip] ?? 0) + 1; return; }
  if (!g.hexes.some(h => h.k === m.hex)) throw Error("没有这个本事"); if (t.golems[m.golem].hex.includes(m.hex)) throw Error("已经会了"); if (hexLeft(t, m.golem) < 1) throw Error("在前两章收藏一张牌才能学"); t.golems[m.golem].hex.push(m.hex);
}
/** 这一章三行住哪几族。困难的迷宫用 B 族换掉 E 族 */
export const taleFamilies = (stage: Stage, level: Level): Family[] => stage === "C" && level === "expert" ? ["C", "A", "B"] : families(stage, level);
export const golemScore = (t: Tale, g: number) => t.golems[g].kept.reduce((a, k) => a + 2 + (k.card.k === "r" ? k.at === 2 ? 3 : k.at === 3 ? 2 : 0 : 0), 0);
export function tally(t: Tale) { const stages = t.marks.reduce((a, m) => a + m.total, 0), stars = t.at >= 5 ? Math.min(15, t.stars) : 0, golems = [0, 1, 2].map(g => golemScore(t, g)); return { stages, stars, golems, total: stages + stars + golems.reduce((a, b) => a + b, 0) }; }
export const verdict = (n: number) => n >= 90 ? "不光找到了宝石，离看懂永恒世界也更近了一步。" : n >= 80 ? "正来劲呢。说不定 1、5、9 配方的谜也能解开。" : n >= 70 ? "我的猫高兴得把我的帽子戴上了！" : n >= 60 ? "成了！宝石的秘密终于解开了。" : "宝石的谜团反而更深了。";
/** 收藏在魔像那里的牌、存档里读出来的进度，形状不对就不要 */
export function cleanTale(raw: unknown): Tale | null {
  const t = raw as Tale | null, int = (v: unknown, a: number, b: number) => Number.isInteger(v) && (v as number) >= a && (v as number) <= b; if (!t || typeof t !== "object" || !TALE_LEVELS.includes(t.level) || !int(t.at, 0, 5) || !int(t.lost, 0, 1) || !int(t.stars, 0, 20) || !int(t.cat, 0, 2) || !Array.isArray(t.golems) || t.golems.length !== 3 || !Array.isArray(t.marks) || t.marks.length !== t.at) return null;
  const out = newTale(t.level); out.at = t.at; out.lost = t.lost; out.stars = t.stars; out.cat = t.cat;
  for (const m of t.marks) { if (!m || !int(m.star, 0, 4) || !int(m.heart, 0, 2) || !int(m.rare, 0, 2) || !int(m.lost, 0, 2) || !int(m.total, 0, 8)) return null; out.marks.push({ star: m.star, heart: m.heart, rare: m.rare, lost: m.lost, total: m.total }); }
  for (let g = 0; g < 3; g++) {
    const q = t.golems[g]; if (!q || typeof q !== "object" || !Array.isArray(q.hex) || !Array.isArray(q.kept)) return null;
    for (const x of GOLEMS[g].tips) { const n = q.dia?.[x.k]; if (n !== undefined) { if (!int(n, 0, x.cost)) return null; out.golems[g].dia[x.k] = n; } }
    for (const k of q.kept) { const c = k?.card; if (!c || !int(k.at, 0, 4) || k.at > t.at || out.golems[g].kept.some(y => y.at === k.at) || typeof c.o !== "string" || c.o.length > 2 || !(c.k === "r" || c.k === "n" && int(c.n, 1, 9) && ["R", "B", "G", "Y", "P", "RG", "BY"].includes(c.c!))) return null; out.golems[g].kept.push({ at: k.at, card: { id: 0, k: c.k, o: c.o, ...(c.k === "n" ? { c: c.c, n: c.n } : {}) } }); }
    for (const h of q.hex) { if (!GOLEMS[g].hexes.some(x => x.k === h) || out.golems[g].hex.includes(h)) return null; out.golems[g].hex.push(h); } if (hexLeft(out, g) < 0) return null;
  }
  for (const f of ["A", "C", "E"] as Family[]) { const e = t.out?.[f]; if (e && new RegExp(`^${f}[1-4]$`).test(e)) out.out[f] = e; } return out;
}
