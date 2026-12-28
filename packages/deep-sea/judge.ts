// 96 项任务的逐墩判定。只用已打出的牌，不看任何人的手牌，所以把结果发给全桌不会泄密。
// 条件出自 catalog.json：第三方整理表，站长 2026-12-28 同意采用；与官方规则书、实拍冲突时以后者为准。
// 1 = 已达成且不会再失败；-1 = 已经不可能达成；0 = 还没定。
import type { Count, Play } from "./table.ts";
export type State = 1 | 0 | -1;
export type Scene = { n: Count; cap: number; tricks: Play[][]; forecast?: number };
const NAME: Record<string, string> = { p: "粉", y: "黄", g: "绿", b: "蓝", s: "潜艇" };
const DECK = [..."pygbs"].flatMap(s => Array.from({ length: s === "s" ? 4 : 9 }, (_, i) => s + (i + 1)));
const v = (c: string) => Number(c[1]);
const power = (c: string, lead: string) => c[0] === "s" ? 10 + v(c) : c[0] === lead[0] ? v(c) : 0;
export const title = (c: string) => c[0] === "s" ? "潜艇 " + c[1] : NAME[c[0]] + " " + c[1];
/** 三、四、五人的点数门槛（48 为严格大于，49 为严格小于）。 */
export const OVER = { 3: 23, 4: 28, 5: 31 }, UNDER = { 3: 8, 4: 12, 5: 16 };
/** 声明必须收到的牌，抽任务时也用它查冲突。 */
export const NEED: Record<number, string[]> = {
  16: ["p3"], 17: ["y1"], 18: ["b4"], 19: ["g6"], 20: ["p3", "y3", "g3", "b3"], 24: ["p9", "y9", "g9", "b9"], 27: ["b1", "b2", "b3"],
  28: ["b6", "y7"], 29: ["p5", "y6"], 30: ["g5", "b8"], 31: ["b5", "p8"], 32: ["p9", "y8"], 33: ["p1", "g7"], 34: ["y9", "b7"], 35: ["g3", "y4", "y5"], 54: ["s3"],
};

export function judge(id: number, p: number, { n, cap, tricks, forecast }: Scene): [State, string] {
  const total = Math.floor(40 / n), left = total - tricks.length;
  const won = tricks.map(t => { const [w, c] = t.reduce((a, b) => power(b[1], t[0][1]) > power(a[1], t[0][1]) ? b : a); return { w, c, cards: t.map(x => x[1]), lead: t[0] }; });
  const own = won.filter(t => t.w === p), k = own.length, mine = own.flatMap(t => t.cards), gone = new Set(won.flatMap(t => t.cards));
  const rest = left ? DECK.filter(c => !gone.has(c)) : [];           // 还可能收到的牌（三人局最后剩一张，谁也不知道是哪张）
  const tally = Array.from({ length: n }, (_, i) => won.filter(t => t.w === i).length), others = tally.filter((_, i) => i !== p);
  const num = (a: string[], f: (c: string) => boolean) => a.filter(f).length;
  const at = (i: number) => won[i]?.w === p;

  const collect = (cards: string[]): [State, string] => {
    const miss = cards.filter(c => !mine.includes(c));
    if (!miss.length) return [1, "已收齐" + cards.map(title).join("、")];
    const lost = miss.find(c => gone.has(c));
    return lost ? [-1, title(lost) + " 被别人收走"] : [left ? 0 : -1, (left ? "还差" : "没收到") + miss.map(title).join("、")];
  };
  const least = (f: (c: string) => boolean, goal: number, what: string): [State, string] => {
    const a = num(mine, f);
    return [a >= goal ? 1 : a + num(rest, f) < goal ? -1 : 0, `收了 ${a} 张${what}，要 ${goal} 张`];
  };
  const exact = (f: (c: string) => boolean, goal: number, what: string): [State, string] => {
    const a = num(mine, f), r = num(rest, f);
    return [a > goal || a + r < goal ? -1 : r ? 0 : 1, goal ? `收了 ${a} 张${what}，要正好 ${goal} 张` : a ? `收了 ${a} 张${what}` : `没收过${what}`];
  };
  /** 赢到这样的一墩就算成；could 判断剩下的牌还凑不凑得出。 */
  const once = (f: (t: typeof won[number]) => boolean, could: boolean, what: string): [State, string] => {
    const i = won.findIndex(t => t.w === p && f(t));
    return i >= 0 ? [1, `第 ${i + 1} 墩做到了`] : [left && could ? 0 : -1, what + (left && !could ? "，剩下的牌凑不出了" : "")];
  };
  const both = (...r: [State, string][]): [State, string] => [r.some(x => x[0] < 0) ? -1 : r.every(x => x[0] > 0) ? 1 : 0, r.map(x => x[1]).join("；")];
  const wins = (goal: number): [State, string] => [k > goal || k + left < goal ? -1 : left ? 0 : 1, `赢了 ${k} 墩，要正好 ${goal} 墩`];
  const clean = (t: { cards: string[] }) => !t.cards.some(c => c[0] === "s");
  const sum = (t: { cards: string[] }) => t.cards.reduce((a, c) => a + v(c), 0);
  const col = (s: string) => (c: string) => c[0] === s, val = (...r: number[]) => (c: string) => c[0] !== "s" && r.includes(v(c));

  switch (true) {
    case id === 1: { const m = Math.max(...others); return [k > m + left ? 1 : k + left <= m ? -1 : 0, `你 ${k} 墩，别人最多 ${m} 墩`]; }
    case id === 2: { const o = tricks.length - k; return [k > o + left ? 1 : k + left <= o ? -1 : 0, `你 ${k} 墩，别人合计 ${o} 墩`]; }
    case id === 3: { const m = Math.min(...others), short = others.reduce((a, o) => a + Math.max(0, k + 1 - o), 0); return [k + left < m || (!left && k < m) ? 1 : short > left ? -1 : 0, `你 ${k} 墩，别人最少 ${m} 墩`]; }
    case id >= 4 && id <= 6: {
      const c = tally[cap], d = k - c, text = `你 ${k} 墩，船长 ${c} 墩`;
      if (id === 6) return [Math.abs(d) > left ? -1 : left ? 0 : 1, text];
      const x = id === 4 ? d : -d; return [x > left ? 1 : x + left <= 0 ? -1 : 0, text];
    }
    case id === 7 || id === 8: { const f = (c: string) => c[0] !== "s" && (id === 7 ? v(c) < 7 : v(c) > 5); return once(t => t.cards.every(f), num(rest, f) >= n, id === 7 ? "还没赢到全部小于 7 的一墩" : "还没赢到全部大于 5 的一墩"); }
    case id === 9 || id === 10 || id === 11 || id === 15: { const r = { 9: 6, 10: 5, 11: 3, 15: 2 }[id]!; return once(t => val(r)(t.c), num(rest, val(r)) > 0, `还没用 ${r} 赢过`); }
    case id >= 12 && id <= 14: {
      const [r, x] = [[7, 5], [4, 8], [6, 6]][id - 12], f = (a: string[], y: number) => num(a, val(y));
      return once(t => val(r)(t.c) && f(t.cards, x) >= (r === x ? 2 : 1), f(rest, r) >= (r === x ? 2 : 1) && f(rest, x) > 0, `还没用 ${r} 收到${r === x ? "另一张" : ""} ${x}`);
    }
    case !!NEED[id] && id !== 54: return collect(NEED[id]);
    case id === 21: return least(val(5), 3, " 5");
    case id === 22: return least(val(9), 3, " 9");
    case id === 23: return least(val(7), 2, " 7");
    case id === 25: return exact(val(6), 3, " 6");
    case id === 26: return exact(val(9), 2, " 9");
    case id === 36: {
      const i = won.findIndex(t => t.cards.includes("g2"));
      return i >= 0 && i < total - 1 ? [-1, `绿 2 在第 ${i + 1} 墩就打出了`] : left ? [0, "等最后一墩的绿 2"] : at(total - 1) && i >= 0 ? [1, "最后一墩收到绿 2"] : [-1, i < 0 ? "绿 2 没有打出来" : "没赢下最后一墩"];
    }
    case id === 37: return both(exact(col("p"), 1, "粉牌"), exact(col("g"), 1, "绿牌"));
    case id === 38: return least(col("y"), 7, "黄牌");
    case id === 39: return least(col("p"), 5, "粉牌");
    case id === 40: return exact(col("g"), 2, "绿牌");
    case id === 41: return exact(col("b"), 2, "蓝牌");
    case id === 42: return exact(col("p"), 1, "粉牌");
    case id === 43: return exact(col("p"), 0, "粉牌");
    case id === 44: { const miss = [..."pygb"].filter(s => !mine.some(col(s))); return miss.length ? [miss.some(s => !rest.some(col(s))) ? -1 : 0, "还缺" + miss.map(s => NAME[s]).join("、")] : [1, "四种颜色都有了"]; }
    case id === 45: { const a = [..."pygb"].map(s => ({ s, h: num(mine, col(s)), r: num(rest, col(s)) })), best = a.reduce((x, y) => y.h > x.h ? y : x), ok = a.some(x => x.h + x.r === 9); return [best.h === 9 ? 1 : ok ? 0 : -1, ok ? best.h ? `最多的是${NAME[best.s]}，${best.h} 张` : "还没收到牌" : "每种颜色都有牌被别人收走"]; }
    case id === 46 || id === 47: { const f = (c: string) => c[0] !== "s" && v(c) % 2 === id - 46; return once(t => t.cards.every(f), num(rest, f) >= n, id === 46 ? "还没赢到全是双数的一墩" : "还没赢到全是单数的一墩"); }
    case id >= 48 && id <= 50: {
      const ok = (x: number) => id === 48 ? x > OVER[n] : id === 49 ? x < UNDER[n] : x === 22 || x === 23, gap = (x: number) => id === 48 ? OVER[n] + 1 - x : id === 49 ? x - UNDER[n] + 1 : Math.min(Math.abs(x - 22), Math.abs(x - 23));
      const pure = own.filter(clean), near = pure.map(sum).sort((a, b) => gap(a) - gap(b))[0];
      const r = rest.filter(c => c[0] !== "s").map(v).sort((a, b) => a - b), lo = r.slice(0, n).reduce((a, b) => a + b, 0), hi = r.slice(-n).reduce((a, b) => a + b, 0);
      return once(t => clean(t) && ok(sum(t)), r.length >= n && (id === 48 ? hi > OVER[n] : id === 49 ? lo < UNDER[n] : lo <= 23 && hi >= 22), !k ? "还没赢过" : near === undefined ? "赢的墩里都有潜艇" : `最接近的一墩 ${near} 点，${(id === 50 ? near < 22 : id === 48) ? "还差" : "多了"} ${gap(near)} 点`);
    }
    case id === 51: return exact(col("s"), 1, "潜艇");
    case id === 52 || id === 53: { const c = id === 52 ? "s1" : "s2", r = collect([c]), e = exact(x => x[0] === "s" && x !== c, 0, "别的潜艇"); return both(r, e); }
    case id === 54: return collect(["s3"]);
    case id === 55 || id === 56: return exact(col("s"), id - 53, "潜艇");
    case id === 57: return exact(col("s"), 0, "潜艇");
    case id === 58 || id === 59: { const c = id === 58 ? "p7" : "g9"; return once(t => t.c[0] === "s" && t.cards.includes(c), !gone.has(c) && rest.some(col("s")), gone.has(c) ? `${title(c)} 已经打出，没被你的潜艇收走` : `还没用潜艇收到${title(c)}`); }
    case id === 60 || id === 61: { const ban = id === 60 ? "pyb" : "pg", i = won.findIndex(t => t.lead[0] === p && ban.includes(t.lead[1][0])); return i >= 0 ? [-1, `第 ${i + 1} 墩用${NAME[won[i].lead[1][0]]}牌首出了`] : [left ? 0 : 1, "没有犯规首出"]; }
    case id === 62: return exact(col("g"), 0, "绿牌");
    case id === 63: return exact(col("y"), 0, "黄牌");
    case id === 64: return exact(c => "pb".includes(c[0]), 0, "粉牌或蓝牌");
    case id === 65: return exact(c => "yg".includes(c[0]), 0, "黄牌或绿牌");
    case id === 66: return exact(val(8, 9), 0, " 8 或 9");
    case id === 67: return exact(val(9), 0, " 9");
    case id === 68: return exact(val(5), 0, " 5");
    case id === 69: return exact(val(1), 0, " 1");
    case id === 70: return exact(val(1, 2, 3), 0, " 1、2、3");
    case id >= 71 && id <= 73: { const m = [4, 3, 5][id - 71], i = won.slice(0, m).findIndex(t => t.w === p); return i >= 0 ? [-1, `第 ${i + 1} 墩赢了`] : [won.length >= m ? 1 : 0, `前 ${Math.min(m, won.length)} 墩都没赢`]; }
    case id === 74: return [k ? -1 : left ? 0 : 1, k ? `第 ${won.findIndex(t => t.w === p) + 1} 墩赢了` : "还没赢过"];
    case id === 75: { const i = won.findIndex((t, j) => j > 0 && t.w === p && at(j - 1)); return i > 0 ? [-1, `第 ${i}、${i + 1} 墩连赢了`] : [left ? 0 : 1, "没有连赢"]; }
    case id === 76: return left ? [0, "等最后一墩"] : at(total - 1) ? [1, "赢下最后一墩"] : [-1, "没赢下最后一墩"];
    case id >= 77 && id <= 79: { const m = 80 - id, i = won.slice(0, m).findIndex(t => t.w !== p); return i >= 0 ? [-1, `第 ${i + 1} 墩没赢`] : [won.length >= m ? 1 : 0, `已赢前 ${Math.min(m, won.length)} 墩`]; }
    case id === 80: return won.length && !at(0) ? [-1, "没赢下第一墩"] : left ? [0, won.length ? "已赢第一墩，等最后一墩" : "等第一墩"] : at(total - 1) ? [1, "首尾两墩都赢了"] : [-1, "没赢下最后一墩"];
    case id === 81: return left ? [k ? -1 : 0, k ? `第 ${won.findIndex(t => t.w === p) + 1} 墩赢早了` : "等最后一墩"] : k === 1 && at(total - 1) ? [1, "只赢了最后一墩"] : [-1, k ? "赢了别的墩" : "没赢下最后一墩"];
    case id === 82: return won.length && !at(0) ? [-1, "没赢下第一墩"] : k > 1 ? [-1, `第 ${won.findIndex((t, i) => i > 0 && t.w === p) + 1} 墩又赢了`] : [left ? 0 : 1, k ? "已赢第一墩，后面都不能赢" : "等第一墩"];
    case id === 83 || id === 84: return wins(id - 82);
    case id === 87: return wins(4);
    case id === 85 || id === 86: {
      const m = id - 83; let run = 0, best = 0; for (const t of won) { run = t.w === p ? run + 1 : 0; best = Math.max(best, run); }
      return [best >= m ? 1 : run + left < m ? -1 : 0, `最长连赢 ${best} 墩`];
    }
    case id === 88 || id === 89: {
      const m = id === 88 ? 3 : 2, w = won.flatMap((t, i) => t.w === p ? [i] : []), gap = k > 1 && w[k - 1] - w[0] + 1 !== k, stop = k > 0 && k < m && w[k - 1] !== won.length - 1;
      return [k > m || gap || stop || k + left < m ? -1 : left ? 0 : 1, `赢了 ${k} 墩${gap || stop ? "，断开了" : ""}`];
    }
    case id === 90 || id === 91: return forecast === undefined ? [left ? 0 : -1, "还没写预测"] : [k > forecast || k + left < forecast ? -1 : left ? 0 : 1, `赢了 ${k} 墩，预测 ${forecast} 墩`];
    case id === 92: {
      const a = num(mine, col("p")), b = num(mine, col("y")), ra = num(rest, col("p")), rb = num(rest, col("y"));
      const bad = a + ra < Math.max(1, b) || b + rb < Math.max(1, a);
      return [bad ? -1 : ra + rb ? 0 : 1, `粉 ${a} 张，黄 ${b} 张`];
    }
    case id === 93 || id === 94: { const [a, b] = id === 93 ? "gy" : "pb"; return once(t => { const x = num(t.cards, col(a)); return x > 0 && x === num(t.cards, col(b)); }, rest.some(col(a)) && rest.some(col(b)), `还没有${NAME[a]}、${NAME[b]}一样多的一墩`); }
    case id === 95 || id === 96: { const [a, b] = id === 95 ? "yb" : "pg", x = num(mine, col(a)), y = num(mine, col(b)); return [x > y + num(rest, col(b)) ? 1 : x + num(rest, col(a)) <= y ? -1 : 0, `${NAME[a]} ${x} 张，${NAME[b]} ${y} 张`]; }
  }
  throw new Error("CHECK_REQUIRED: task " + id);
}
