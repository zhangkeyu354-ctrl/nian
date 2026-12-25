import { CLOCK, TOKENS, type Check, type Clock, type Result, type Rule, type Suit, type TokenId } from "../../../../packages/take-time/src/engine.ts";

export const short = (n: string) => n.replace(/^电脑·/, "");
export const suitName = (s: Suit) => s === "S" ? "日" : "月";
const list = (v: number[]) => v.join("、");
/** 表盘上印的那条规则，说成一句话 */
export function ruleText(r: Rule, clock: Clock): string {
  const max = (s?: Suit) => s ? `${suitName(s)}牌里` : "打出的牌里";
  switch (r.k) {
    case "n": return `正好 ${r.n} 张牌`;
    case "mix": return `正好 ${[r.s && `${r.s} 张日牌`, r.m && `${r.m} 张月牌`].filter(Boolean).join("加 ")}`;
    case "near": return `六个时段里，这里的数最靠近 ${r.t}，并列也算`;
    case "ban": return `不能有点数 ${list(r.v)}`;
    case "ext": return clock.rules.flat().filter(x => x.k === "ext" && !x.hi && !x.suit).length === 2 && !r.hi ? "全场最小的两张，两处各放一张" : `${max(r.suit)}最${r.hi ? "大" : "小"}的一张要在这里`;
    case "nth": return r.at === "last" ? "全队最后一张放这里" : `全队第 ${list(r.at)} 张放这里`;
    case "sum": return `数值在 ${r.lo} 到 ${r.hi} 之间`;
    case "draw": return "往这里放一张，就从牌堆补一张";
    case "spin": return `往这里放一张，表盘${r.d > 0 ? "顺" : "逆"}时针转一格`;
    case "no": return "这个时段对着的位置不能放牌";
    case "bird": return `往这里放一张，沙影雀${r.d > 0 ? "顺" : "逆"}时针走 ${Math.abs(r.d)} 格`;
  }
}
/** 整面钟的规则。main 是最要紧的，排在盘子上方；其余在规则页里看 */
export function clockRules(id: string, tokens: TokenId[] = []): { short: string; text: string; token?: TokenId }[] {
  const c = CLOCK[id], out: { short: string; text: string; token?: TokenId }[] = [];
  out.push(c.printed ? { short: "指针起，不变小", text: "从指针指着的时段开始顺时针数，每个时段的数都不比前一个小，一样大也行。每个时段至少一张牌。" } : { short: "指针可以挪", text: "指针开始时随便摆，从它指着的时段顺时针数，每个时段的数都不比前一个小。最后翻开时，换个起点能过也算过。" });
  if (!c.uncapped) out.push({ short: "每段最多 24", text: "一个时段的牌加起来不能超过 24。" });
  if (c.dark) out.push({ short: "全部暗放", text: "这一关一张都不能明放。" });
  if (c.pick) out.push({ short: { high: "只能出最大的", low: "只能出最小的", left: "只能出最左边的" }[c.pick], text: { high: "轮到你时，只能出手里点数最大的牌。", low: "轮到你时，只能出手里点数最小的牌。", left: "手牌顺序不能动，每次只能出最左边那张。" }[c.pick] });
  if (c.two) out.push({ short: "每段正好两张", text: "每个时段正好放两张牌。" });
  if (c.diff) out.push({ short: "比的是差", text: "每个时段的数，是那两张牌大的减小的，不是加起来。24 的上限仍按加起来算。" });
  if (c.gap) out.push({ short: `${c.gap[0] + 1} 和 ${c.gap[1] + 1} 差 ${c.gap[2]} 以上`, text: `${c.gap[0] + 1} 号和 ${c.gap[1] + 1} 号时段的数，至少差 ${c.gap[2]}。` });
  if (c.step) out.push({ short: `相邻差 ${c.step} 以上`, text: `一路数过去，后一个时段至少比前一个大 ${c.step}。` });
  for (const [a, b] of c.same ?? []) out.push({ short: `${a + 1} 和 ${b + 1} 一样`, text: `${a + 1} 号和 ${b + 1} 号时段的数要一样。` });
  if (c.spread !== undefined) out.push({ short: `最大最小差 ${c.spread} 以内`, text: `六个时段里，最大的数和最小的数最多差 ${c.spread}。` });
  if (c.second !== undefined) out.push({ short: "蓝针再数一遍", text: "从蓝色细针开始顺时针，每个时段先放下的那张牌也要一张不比一张小。" });
  if (c.block !== undefined) out.push({ short: "红针指着不能放", text: "红针两头指着的两个时段现在不能放。每放一张牌，红针顺时针走一格。" });
  if (c.bird) out.push(c.bird.cross === "never" ? { short: "沙影雀别过指针", text: "放牌会赶着沙影雀走，它一次都不能越过指针。放到它停着的时段，它还会多走 1 格。" } : { short: "最后一张让雀过针", text: "沙影雀要在最后一张牌时越过指针，早了晚了都不行。放到它停着的时段，它还会多走 1 格。" });
  for (const t of tokens) out.push({ short: TOKENS[t].name, text: TOKENS[t].text, token: t }); return out;
}
/** 揭晓后逐条念的结果 */
export function checkText(x: Check, id: string, r: Result): string {
  const c = CLOCK[id], where = (rot = r.rot) => x.at.map(a => ((a - rot) % 6 + 6) % 6 + 1), w = where(), say = w.map(n => n + " 号").join("、");
  switch (x.k) {
    case "fill": return x.ok ? "每个时段都有牌" : `${say}时段没有牌`;
    case "rise": return x.ok ? "从指针数过去，一个不比一个小" : `数到 ${say}时变小了`;
    case "cap": return x.ok ? "没有时段超过 24" : `${say}时段超过了 24`;
    case "two": return x.ok ? "每个时段正好两张" : `${say}时段不是两张`;
    case "step": return x.ok ? `相邻时段都差 ${x.n} 以上` : `${say}和前一个差得不够 ${x.n}`;
    case "gap": return `${say}时段差 ${x.got}，${x.ok ? "够了" : `要差 ${x.n} 以上`}`;
    case "same": return x.ok ? `${say}时段一样大` : `${say}时段不一样大`;
    case "spread": case "span": return `最大和最小差 ${x.got}${x.ok ? "" : `，不能超过 ${x.k === "span" ? 12 : x.n}`}`;
    case "second": return x.ok ? "蓝针那一遍也对" : `蓝针那一遍，${say}时段先放的牌变小了`;
    case "bird-never": return x.ok ? "沙影雀没有越过指针" : "沙影雀越过了指针";
    case "bird-last": return x.ok ? "最后一张牌让沙影雀越过了指针" : x.n ? `第 ${x.n} 张牌时，沙影雀就越过了指针` : "沙影雀最后也没越过指针";
  }
  return `${say}时段：${x.rule ? ruleText(x.rule, c) : ""}${x.ok ? "" : x.got !== undefined && (x.k === "near" || x.k === "sum" || x.k === "n") ? `（现在是 ${x.got}${x.k === "n" ? " 张" : ""}）` : ""}`;
}
export const CN = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
export const chapterName = (ch: string) => ch === "M" ? "幻影扩展" : `第${CN[Number(ch)]}章`;
