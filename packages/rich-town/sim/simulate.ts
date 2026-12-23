// 用法：node sim/simulate.ts <场次> <人数> [打法名]。输出每种打法的胜率、节奏和单次最大付款。
import { create, apply, botAct, setRandom, worth, leader, owned, RULES, waiting, mapOf, type Mode, type State, type Style } from "../src/index.ts";
const mul = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function play(n: number, seed: number, styles: Style[] = [], opt: { map?: number; mode?: Mode } = {}) {
  const s = create(n, seed, opt); setRandom(mul(seed * 7 + 1)); const m = { lead: [] as number[], acts: 0, turns: 0, choices: 0, big: 0, gap: 0, half: [] as number[] };
  let g = 0, last = -1;
  while (!s.over) {
    if (++g > 20000) throw new Error("卡住 " + JSON.stringify(s.pend));
    if (s.round !== last) { last = s.round; const l = leader(s); m.lead.push(l[0]); if (s.round === Math.floor(s.rounds * 2 / 3)) m.half = l; }
    const d = s.pend!; if (d.k === "act") m.acts++; else m.choices++;
    const who = waiting(s)[0];
    const a = botAct(s, who, styles[who] ?? {}); const e = apply(s, who, a); if (e) throw new Error(`${d.k} ${JSON.stringify(a)} ${e}`);
    for (const x of s.ev) if (x.k === "rent") m.big = Math.max(m.big, x.n as number);
    for (const P of s.players) for (const v of [P.cash, P.dep, P.pt, P.loan, ...P.stocks]) if (!(v >= 0)) throw new Error("负数 " + JSON.stringify(P));
  }
  const w = s.players.map((_, i) => worth(s, i)), l = leader(s); return { s, w, win: l[0], m };
}
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
if (process.argv[1]?.endsWith("simulate.ts")) {
  const N = +process.argv[2], n = +process.argv[3], name = process.argv[4], opt = { map: +(process.env.MAP ?? 0), mode: JSON.parse(process.env.MODE ?? "{}") as Mode };
  const S: Record<string, Style> = { 不买地: { buy: false }, 不加盖: { build: 99 }, 狂盖楼: { build: 0.2 }, 炒股: { stock: 0.5 }, 不炒股: { stock: 0 }, 不用道具: { cards: false }, 从不开车: { ban: ["car", "moto"] }, 不买汽车: { ban: ["car"] }, 小游戏高手: { skill: 3 }, 高手不买地: { skill: 3, buy: false }, 大圈: { route: "big" }, 中圈: { route: "mid" }, 小圈: { route: "small" }, 总一骰: { dice: 1 }, 总两骰: { dice: 2 }, 不谈判: { trade: false }, 连锁: { chain: true }, 不连锁: { chain: false }, 乱点: { random: true }, 商场: { bigType: "mall" }, 酒店: { bigType: "hotel" }, 加油站: { bigType: "gas" }, 研究所: { bigType: "lab" }, 公园: { bigType: "park" } };
  if (name && name !== "base") for (const k of name.split(",")) { let h = 0; for (let i = 0; i < N; i++) { const seat = i % n, st: Style[] = []; st[seat] = S[k]; if (play(n, i + 1, st, opt).win === seat) h++; } console.log(k, (h / N * 100).toFixed(1) + "%", "平均应为", (100 / n).toFixed(1) + "%"); }
  else {
    const r = Array.from({ length: N }, (_, i) => play(n, i + 1, [], opt)); const st = (k: string) => avg(r.flatMap((x) => x.s.players.map((P) => P.stat[k] ?? 0)));
    const q = (a: number[], p: number) => [...a].sort((x, y) => x - y)[Math.floor(a.length * p)];
    console.log(`${n}人 ${r[0].s.rounds}轮 ${N}局`); console.log("座位胜率", r[0].w.map((_, i) => (r.filter((x) => x.win === i).length / N * 100).toFixed(1)).join(" "));
    console.log("终局资产 第一/中间/最后", [0, Math.floor(n / 2), n - 1].map((i) => Math.round(avg(r.map((x) => [...x.w].sort((a, b) => b - a)[i])))).join(" / "));
    console.log("领先者换人次数", avg(r.map((x) => x.m.lead.filter((v, i, a) => i && v !== a[i - 1]).length)).toFixed(1), "三分之二时第一最后赢", (avg(r.map((x) => +(x.m.half[0] === x.win))) * 100).toFixed(0) + "%", "当时倒数第一翻盘", (avg(r.map((x) => +(x.m.half.at(-1) === x.win))) * 100).toFixed(1) + "%");
    console.log("单局最大一笔租 中位/九成五/最高", q(r.map((x) => x.m.big), .5), q(r.map((x) => x.m.big), .95), q(r.map((x) => x.m.big), .999), "上限", RULES.rentCap);
    console.log("小游戏场数", avg(r.map((x) => x.s.minis)).toFixed(1), "地卖出", (avg(r.map((x) => Object.keys(x.s.props).length)) / mapOf(r[0].s).props.length * 100).toFixed(0) + "%", "每人加盖", st("built").toFixed(1), "用道具", st("cards").toFixed(1), "圈数", st("laps").toFixed(1), "停回合", st("skipped").toFixed(2), "谈成", st("deals").toFixed(2), "救济", avg(r.map((x) => x.s.players.filter((P) => P.broke).length)).toFixed(2), "被迫卖地", st("forced").toFixed(2));
    console.log("每人收入 工资", Math.round(st("wage")), "营业额", Math.round(st("biz")), "租金", Math.round(st("rent")), "分红", Math.round(st("dividend")), "目的地", Math.round(st("dest")), "事件", Math.round(st("event")), "乐透", Math.round(st("lotto")), "点券(赛/路)", Math.round(st("ptMini")), Math.round(st("ptRoad")));
    console.log("实际轮数", avg(r.map((x) => x.s.round)).toFixed(1), "其他收入", ["task", "pool", "grand", "bounty", "last", "goal", "award", "pet", "debt", "undo", "sold"].map((k) => k + " " + Math.round(st(k))).join("，"), "秘密任务完成", (avg(r.map((x) => x.s.goals.length)) / n * 100).toFixed(0) + "%", "连锁", avg(r.map((x) => Object.values(x.s.props).filter((q) => q.type === "chain").length)).toFixed(1), "抵押", st("forced").toFixed(1));
    console.log("终局建筑层数分布", [0, 1, 2, 3, 4, 5].map((l) => avg(r.map((x) => Object.values(x.s.props).filter((q) => q.lv === l).length)).toFixed(1)).join(" "), "股价", [0, 1, 2, 3, 4].map((c) => Math.round(avg(r.map((x) => x.s.price[c])))).join(" "));
  }
}
void owned; export type { State };
