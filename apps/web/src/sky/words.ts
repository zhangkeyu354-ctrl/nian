import { ALARMS, blue, checks, end, fog, glide, has, ICE, landing, orange, ROLE, sc, silenced, stops, windNow, type Ev, type Loss, type Seat, type State } from "../../../../packages/sky-team/src/engine.ts";
import type { Cue } from "./sfx.ts";
const n = (at: string) => Number(at.slice(-1));
/** 位置的名字 */
export function spotName(at: string): string {
  if (at.startsWith("axis")) return "轴线"; if (at.startsWith("engine")) return "引擎"; if (at.startsWith("radio")) return "无线电"; if (at.startsWith("gear")) return "起落架"; if (at.startsWith("flap")) return "襟翼"; if (at.startsWith("brake")) return "刹车"; if (at.startsWith("ice")) return "冰面刹车"; if (at.startsWith("focus")) return "专注"; if (at === "fuel") return "燃油"; if (at.startsWith("train")) return "训练实习生"; return `${ALARMS[n(at)]?.name ?? ""}警报`;
}
export const tilt = (a: number) => a ? `往${ROLE[a < 0 ? 0 : 1]}那边偏 ${Math.abs(a)} 格` : "放平";
export const LOSS: Record<Loss, [string, string]> = {
  spin: ["失控了", "轴线偏到了 3 格，飞机翻了过去"], crash: ["撞机了", "往前飞的时候，眼前那一格还有飞机"], turn: ["转弯失败", "离开这一格时，飞机的倾斜不合要求"], overshoot: ["飞过头了", "已经到了机场，还在往前飞"], short: ["没飞到机场", "高度已经到底，离机场还差一段"],
  fuel: ["燃油耗尽", "油箱见底，飞机掉了下去"], empty: ["没人操纵", "轴线或引擎还空着，这一轮就结束了"], speed: ["刹不住", "落地速度超过了刹车能承受的"], landing: ["降落失败", "落地时还有条件没做到"], quit: ["提前结束", "房主结束了这一局"],
};
export const WARN: Record<string, string> = { spin: "轴线会偏到 3 格，飞机马上失控", crash: "眼前还有飞机，往前飞会撞上", turn: "现在的倾斜不能这样转弯，往前飞会失败", overshoot: "会飞过机场", fuel: "燃油会用光", speed: "落地速度超过刹车，会冲出跑道", empty: "剩下的骰子不够放满轴线和引擎，这一轮会输" };
export const CHECK: Record<string, string> = { clear: "航线上没有飞机", switches: "起落架和襟翼全开", level: "轴线放平", speed: "速度没超过刹车", intern: "实习生训练完", ice: "冰面刹车全开" };
/** 放下去会怎么样。只说这一步能算准的 */
export function foresee(s: State, me: Seat, at: string, v: number): string {
  const i = n(at); if (at.startsWith("alarm")) return `解除${ALARMS[i].name}警报，这颗骰子就用掉了`; if (silenced(s, at)) return "警报还响着，放这里没有效果"; const wind = windNow(s);
  if (at.startsWith("axis")) { const o = s.spots[i ? "axis0" : "axis1"]; if (!o) return `等${ROLE[1 - i]}也放好，差几点就往大的那边偏几格`; const to = s.axis + (i ? v - o.v : o.v - v); return Math.abs(to) >= 3 ? "轴线会偏到 3 格" : to === s.axis ? `两边一样大，保持${to ? tilt(to) : "放平"}` : to ? `飞机会${tilt(to)}` : "飞机会放平"; }
  if (at.startsWith("engine")) { const o = s.spots[i ? "engine0" : "engine1"]; if (!o) return landing(s) ? `最后一轮，两边加起来${stops(s) ? `不能超过 ${stops(s)}` : "要刹得住，现在还没有刹车"}` : `等${ROLE[1 - i]}也放好，两边加起来就是速度`; const sum = v + o.v + wind, leak = has(sc(s), "leak") ? `，漏油 ${Math.abs(v - o.v) + 1}` : "", w = wind ? `（含风 ${wind > 0 ? "+" : ""}${wind}）` : ""; if (landing(s)) return `落地速度 ${sum}${w}，刹车${stops(s) ? `最多停住 ${stops(s)}` : "还没放"}${leak}`; const go = sum <= blue(s) ? 0 : sum <= orange(s) ? 1 : 2; return `速度 ${sum}${w}，${go ? `前进 ${go} 格` : "留在原地"}${leak}`; }
  if (at.startsWith("radio")) { const to = s.pos + v - 1; return to <= end(s) && s.planes[to] ? `请走${v === 1 ? "眼前" : `第 ${v} 格`}的一架飞机` : `第 ${v} 格没有飞机，放了没用`; }
  if (at.startsWith("gear")) return s.gear[i] ? "这一格起落架已经放下，再放没用" : `放下起落架，速度到 ${blue(s) + 1} 以内都不前进`; if (at.startsWith("flap")) return s.flaps[i] ? "这一格襟翼已经放下，再放没用" : `放下襟翼，速度到 ${orange(s) + 1} 以内最多走 1 格`;
  if (at.startsWith("brake")) return s.brake > i ? "这一档刹车已经打开，再放没用" : `打开刹车，落地速度最多可以到 ${i * 2 + 2}`; if (at.startsWith("ice")) return s.spots[at.replace(/([AB])/, x => x === "A" ? "B" : "A")] ? `上下凑齐，刹车推到 ${ICE[i]}` : `还差另一半 ${ICE[i]} 点，这一轮凑不齐就作废`;
  if (at.startsWith("focus")) return s.coffee < 3 ? "得到一杯咖啡" : "咖啡已经存满，放了没用"; if (at === "fuel") return `用掉 ${v} 格燃油，这一轮就不再扣 6 格`; if (at.startsWith("train")) return "换一枚实习生标记，马上放到别的位置"; void me; return "";
}
export const SOUND: Partial<Record<string, Cue>> = { round: "chime", gift: "gift", traffic: "dice1", alarm: "alarm", quiet: "quiet", roll: "roll", antic: "roll", coffee: "sip", place: "place", train: "place", calm: "calm", dead: "dead", axis: "creak", wind: "wind", speed: "engine", brake: "brake", fly: "whoosh", radio: "radio", static: "static", switch: "click", fuel: "fuel", fog: "roll", bump: "bump", black: "dice1", picked: "roll", flip: "place", swap: "gift", timeout: "dead", drop: "drop", win: "win", lose: "lose" };
/** 记录和画面上的小标题 */
export function say(e: Ev, who: (i?: number) => string, s?: State): string {
  const w = who(e.seat); switch (e.t) {
    case "round": return e.v === 6 ? "最后一轮，准备落地" : `下降到 ${[6000, 5000, 4000, 3000, 2000, 1000][e.v!]} 英尺`; case "gift": return e.k === "coffee" ? "得到一杯咖啡" : "得到一枚重掷标记"; case "traffic": return e.b ? `交通骰 ${e.v}，那里多了一架飞机` : `交通骰 ${e.v}，没有多余的飞机可放`; case "alarm": return `${ALARMS[e.v!]?.name}警报响了`;
    case "quiet": return "通讯中断，这一轮不能商量"; case "coffee": return `${w}喝咖啡，${e.a} 点变成 ${e.b} 点`; case "place": return `${w}把 ${e.v} 放到${spotName(e.at!)}`; case "train": return `${w}带实习生，拿到 ${e.v} 号标记`; case "calm": return `${w}解除了${ALARMS[e.v!].name}警报`; case "dead": return `警报响着，${spotName(e.at!)}没有反应`;
    case "axis": return e.v ? `轴线${tilt(e.b!)}`.replace("轴线放平", "轴线回到水平") : `两边一样大，轴线不动`; case "wind": return `风变成 ${e.b! > 0 ? "+" : ""}${e.b}`; case "speed": return `速度 ${e.v}${e.c ? `，含风 ${e.c > 0 ? "+" : ""}${e.c}` : ""}`; case "fly": return "前进 1 格"; case "brake": return "刹住了"; case "radio": return "请走一架飞机"; case "static": return "那里没有飞机";
    case "switch": return `${spotName(e.at!)}打开`; case "fuel": return `燃油减 ${e.v}，还剩 ${e.a}`; case "fog": return `${w}补掷一颗骰子`; case "bump": return `颠簸，${w}剩下的骰子重掷`; case "black": return `同步，黑骰 ${e.v}，由副机长放`; case "pass": return `${w}没有地方能放，跳过一颗`; case "again": return `${w}用了重掷标记`; case "picked": return e.v ? `${w}重掷 ${e.v} 颗` : `${w}没有重掷`;
    case "antic": return e.l?.length === 0 ? `${w}没有用预判` : `${w}用了预判`; case "flip": return `${w}用应变翻了一颗骰子`; case "swap": return "两人换了一颗骰子的点数"; case "offer": return `${w}想换一颗骰子`; case "timeout": return "时间到"; case "drop": return ""; case "win": return "安全落地"; case "lose": return LOSS[e.k as Loss]?.[0] ?? "失败"; default: void s; return "";
  }
}
/** 出发前告诉人这条航线有什么特别的 */
export const MOD: Record<string, [string, string]> = {
  kerosene: ["燃油", "一共 20 格。每轮放一颗骰子在燃油上，几点就用几格；不放就用 6 格。"], leak: ["漏油", "一共 20 格。每轮用掉的油，是两颗引擎骰的差再加 1。"], wind: ["风", "轴线偏几格，风盘就转几格。风的数字会加进速度，落地那一轮也算。"], ice: ["冰面跑道", "刹车换成冰面刹车：同一轮里上下放两颗一样的骰子才算，2、3、4、5 四档全开才能落地。"],
  intern: ["实习生", "用一颗骰子换一枚实习生标记，当成那个点数的骰子马上用。六枚全用完才能落地。"], realtime: ["限时", "掷完骰子开始倒数。到时间没放的骰子作废，轴线和引擎空着就失败。"], alarms: ["警报", "警报响着，那个设备放了骰子也没用。用对的点数和颜色才能解除。"], trust: ["通讯中断", "一轮结束时停在有这个标志的格子上，下一轮就不能商量，直接掷骰。"],
};
/** 这条航线自己的规矩 */
export const special = (S: ReturnType<typeof sc>): [string, string][] => [
  ...(S.feet === 5000 ? [["5000 英尺起步", "少一轮，也没有开局那枚重掷标记。副机长先手。"] as [string, string]] : []), ...(["A", "C", "D"].includes(S.alt) ? [["低能见度", "这几轮开头只掷 2 颗。前两次放完，各补掷 1 颗。"] as [string, string]] : []), ...(["B", "C", "D"].includes(S.alt) ? [["颠簸", "每放一颗骰子，自己剩下的全部重掷。"] as [string, string]] : []),
  ...(glide(S) ? [["引擎停了", "每人掷 4 颗只用 3 颗。每轮结束，飞机自己往前滑 1 格。"] as [string, string]] : []), ...(S.air === "WAW" ? [["起落架卡住", "起落架放不下来，也不用放，用机腹着陆。"] as [string, string]] : []), ...(S.air === "NZIR" ? [["逆风和冰原", `风是反着吹的，开始时速度减 3。${S.box === "turbulence" ? "航线上挡路的是企鹅。" : ""}`] as [string, string]] : []),
];
/** 每座机场一句话 */
export const PLACE: Record<string, string> = {
  YUL: "圣劳伦斯河边，枫叶正红。第一次搭档就从这里开始。", HND: "跑道伸进东京湾，对面是灯塔和高楼。转弯要早点准备。", LHR: "泰晤士河上空很忙，前面排着长队。", ATL: "穿过云层就是一片森林和全世界最忙的机场。", OSL: "松林盖着雪，油表要盯紧。", PRG: "红屋顶和城堡就在河边。两张能力，好好配合。", KUL: "棕榈林里一条长跑道，航线拐来拐去。", GIG: "海湾里风大，糖面包山就在左边。",
  TGU: "四面都是山，跑道又短又急。", KEF: "火山灰、苔原和一条结冰的跑道。", PBH: "喜马拉雅的山谷里，只有很少人敢在这里降落。", BLQ: "两座斜塔远远看着你，油箱却在漏。", BUD: "顺着多瑙河飞进城，风推着你往前赶。", CDG: "铁塔出现在左前方，机舱里还有个实习生。", DUS: "莱茵河边云很低，动作要快。", LGA: "右边是曼哈顿，跑道两头都是水，还结了冰。", TER: "引擎全停，只能滑翔到大西洋中间的小岛。",
  NZIR: "一整块海冰当跑道，迎面是南极的风。", CPT: "桌山就在前面，海风从两边吹来。", KBP: "金色的麦田和教堂圆顶。鸟群撞坏了通话器。", PEK: "长城在山脊上，城里雾很大。", SYD: "飞了十几个小时，歌剧院就在前面，仪表开始闹脾气。", MAD: "高原上的太阳很晒，只给你六轮。", SXM: "跑道就在沙滩后面，游客都抬头看着你。", WAW: "起落架放不下来，用肚皮着陆。",
};
export const lit = (s: State) => ({ list: checks(s), fog: fog(s) });
