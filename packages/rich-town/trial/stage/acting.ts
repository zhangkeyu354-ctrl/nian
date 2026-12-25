// 十二个人物各自的戏：高兴和倒霉时的动作，还有台词。顺序和 art.ts 里的人物一样：你、紫薯、阿柴、闪电、圆子、豆包、海带、年糕、刺刺、板栗、豆腐、罐头。
import { worn, type Pose } from "./art.ts";
/** 某一刻的样子：dx、y 是离原地多远，rot 是歪多少，sq 是拉高还是压扁，wide 是另外放宽多少。没写的就是平常样子。 */
export interface Look { dx?: number; y?: number; rot?: number; sq?: number; wide?: number; pose?: Pose }
/** ms 是多长；at 到这个时刻放一次小碎屑（颜色是 cols）或冒烟。k 从 0 到 1，到 1 时要回到平常样子。 */
export interface Move { ms: number; f: (k: number) => Look; at?: number; cols?: string[]; smoke?: boolean }
const { PI, abs, sin, cos, min, max, floor } = Math;
/** 慢慢进、停一会儿、慢慢出。 */
const hold = (k: number, a = 0.2) => { const x = min(1, k / a, (1 - k) / a); return x * x * (3 - 2 * x); };
/** 绕着身子中间转，不是绕着脚转。h 是身子中间有多高。 */
const spin = (rot: number, h = 1.05): Look => ({ rot, dx: h * sin(rot), y: h * (1 - cos(rot)) });

export const JOY: Move[] = [
  // 你：蹦一下，再翻个跟头
  { ms: 1250, at: 0.85, cols: ["#ff5b4a", "#fffcf3"], f: (k) => { if (k < 0.3) return { y: sin(k / 0.3 * PI) * 0.6 }; if (k > 0.85) return { sq: 1 - sin((k - 0.85) / 0.15 * PI) * 0.16 }; const q = (k - 0.3) / 0.55, s = spin(-q * 2 * PI); return { ...s, y: s.y! + sin(q * PI) * 1.5 }; } },
  // 紫薯：伸个大懒腰，懒洋洋蹦一下
  { ms: 1500, at: 0.86, cols: ["#b795f7", "#7ec96b"], f: (k) => (k < 0.68 ? { sq: 1 + hold(k / 0.68, 0.35) * 0.24, rot: sin(k * 9) * 0.07 } : { y: sin((k - 0.68) / 0.32 * PI) * 0.45, pose: k > 0.95 ? "a" : "up" }) },
  // 阿柴：追着尾巴转圈
  { ms: 1350, at: 0.5, cols: ["#ffb066", "#fffcf3"], f: (k) => ({ wide: max(0.22, abs(cos(k * 5 * PI))), y: abs(sin(k * 5 * PI)) * 0.28, dx: sin(k * 2 * PI) * 0.4, pose: floor(k * 14) % 2 ? "up" : "r" }) },
  // 闪电：左右瞬移
  { ms: 1050, at: 0.45, cols: ["#ffc52e", "#ffe39a", "#8fb0d8"], f: (k) => { const n = floor(k * 9), side = k > 0.9 ? 0 : [0, 1, -1, 0.8, -0.8, 1.1, -0.5, 0.5, 0, 0][n]; return { dx: side, y: side ? 0.25 : 0, wide: k * 9 - n < 0.25 ? 0.55 : 1, rot: -side * 0.12 }; } },
  // 圆子：像皮球一样弹，越弹越低
  { ms: 1400, at: 0.42, cols: ["#ff9fbf", "#fffcf3", "#8fcf7a"], f: (k) => { const ends = [0, 0.42, 0.74, 1], i = k < 0.42 ? 0 : k < 0.74 ? 1 : 2, q = (k - ends[i]) / (ends[i + 1] - ends[i]), top = [1.5, 0.8, 0.3][i], edge = max(0, 1 - min(q, 1 - q) / 0.14); return { y: sin(q * PI) * top, sq: 1 + 0.12 * (1 - edge) * (i < 2 ? 1 : 0.4) - edge * 0.26 * (k > 0.95 || k < 0.05 ? 0.3 : 1), rot: sin(k * 2 * PI) * 0.1 }; } },
  // 豆包：高兴得鼓起来，再噗地瘪回去
  { ms: 1450, at: 0.68, smoke: true, f: (k) => { if (k < 0.68) { const q = k / 0.68; return { wide: 1 + q * q * 0.42, sq: 1 + q * q * 0.2, dx: q > 0.7 ? sin(k * 90) * 0.04 : 0 }; } const q = (k - 0.68) / 0.32; return { sq: 1 - sin(q * 3 * PI) * 0.16 * (1 - q), y: sin(q * PI) * 0.3 }; } },
  // 海带：扭起来
  { ms: 1650, at: 0.5, cols: ["#4fae7c", "#8fd0ff"], f: (k) => { const e = hold(k, 0.12); return { rot: sin(k * 6 * PI) * 0.26 * e, dx: sin(k * 6 * PI + 0.5) * 0.24 * e, sq: 1 + sin(k * 12 * PI) * 0.07 * e, pose: floor(k * 6) % 2 ? "up" : "a" }; } },
  // 年糕：越拉越高，啪地弹回来
  { ms: 1500, at: 0.66, cols: ["#ff5b4a", "#ffc52e", "#fff3dc"], f: (k) => { if (k < 0.62) { const q = k / 0.62; return { sq: 1 + q * q * 0.6, wide: 1 + q * q * 0.6, rot: sin(k * 12) * 0.05 * q }; } const q = (k - 0.62) / 0.38; return { sq: 1 - cos(q * 3.5 * PI) * 0.26 * (1 - q) * (q < 0.04 ? 0 : 1), y: sin(min(1, q * 1.4) * PI) * 0.35 }; } },
  // 刺刺：骑马似的一颠一颠
  { ms: 1500, at: 0.5, cols: ["#d99a5b", "#6cc070"], f: (k) => { const e = hold(k, 0.12); return { y: abs(sin(k * 5 * PI)) * 0.45 * e, rot: sin(k * 5 * PI) * 0.2 * e, dx: sin(k * 2 * PI) * 0.35, pose: floor(k * 10) % 2 ? "up" : "r" }; } },
  // 板栗：抡圆了挥一棒，再蹦一下
  { ms: 1350, at: 0.5, cols: ["#3f8efc", "#fffcf3", "#edc692"], f: (k) => { if (k < 0.3) return { rot: -sin(k / 0.3 * PI / 2) * 0.35, pose: "l" }; if (k < 0.55) { const q = (k - 0.3) / 0.25; return { rot: -0.35 + q * 0.75, wide: max(0.3, abs(cos(q * 2 * PI))), pose: "r" }; } const q = (k - 0.55) / 0.45; return { rot: 0.4 * (1 - q), y: abs(sin(q * 2 * PI)) * 0.6 * (1 - q * 0.4) }; } },
  // 豆腐：像果冻一样抖，再像骰子一样翻一圈
  { ms: 1500, at: 0.84, cols: ["#ff86b8", "#fff6e2"], f: (k) => { if (k < 0.34) { const j = sin(k * 60) * 0.1; return { sq: 1 + j, wide: 1 - j * 0.4 }; } if (k > 0.84) return { sq: 1 - sin((k - 0.84) / 0.16 * 2 * PI) * 0.14 }; const q = (k - 0.34) / 0.5, s = spin(q * 2 * PI, 0.9); return { ...s, y: s.y! + sin(q * PI) * 1.1 }; } },
  // 罐头：一格一格转圈，机器人舞
  { ms: 1600, at: 0.55, cols: ["#ffc52e", "#d3dbe6"], f: (k) => { const n = floor(k * 10), odd = n % 2; return k > 0.92 ? {} : { wide: [1, 0.6, 0.3, 0.6][n % 4], rot: (odd ? 0.14 : -0.14), y: odd ? 0.16 : 0, pose: odd ? "up" : "a" }; } },
];
export const GLOOM: Move[] = [
  // 你：气得直跺脚，然后蹲下
  { ms: 1250, f: (k) => (k < 0.5 ? { y: abs(sin(k * 8 * PI)) * 0.14, dx: sin(k * 60) * 0.03 } : { sq: 1 - hold((k - 0.5) * 2, 0.25) * 0.24 }) },
  // 紫薯：直接倒下睡
  { ms: 1500, f: (k) => ({ rot: hold(k, 0.24) * -1.42, y: hold(k, 0.24) * 0.32, sq: 1 + sin(k * 14) * 0.03 * hold(k) }) },
  // 阿柴：趴下发抖
  { ms: 1300, f: (k) => ({ sq: 1 - hold(k) * 0.38, dx: sin(k * 100) * 0.035 * hold(k) }) },
  // 闪电：缩成一小团，下起雨来
  { ms: 1350, at: 0.3, cols: ["#8fd0ff", "#5aa9e6"], f: (k) => { const e = hold(k); return { sq: 1 - e * 0.3, wide: 1 - e * 0.4, dx: sin(k * 70) * 0.03 * e }; } },
  // 圆子：骨碌碌滚一圈
  { ms: 1400, f: (k) => { const q = k < 0.5 ? k * 2 : 2 - k * 2, e = q * q * (3 - 2 * q), s = spin(-e * 1.75, 0.9); return { ...s, dx: s.dx! + e * 0.7 }; } },
  // 豆包：漏气，瘪成一张皮
  { ms: 1450, at: 0.12, smoke: true, f: (k) => ({ sq: 1 - hold(k, 0.3) * 0.46, wide: 1 - hold(k, 0.3) * 0.12, dx: k < 0.3 ? sin(k * 80) * 0.09 : 0 }) },
  // 海带：蔫了，往一边耷拉
  { ms: 1500, f: (k) => { const e = hold(k, 0.28); return { rot: e * (0.5 + sin(k * 12) * 0.05), sq: 1 - e * 0.14 }; } },
  // 年糕：摊成一块饼
  { ms: 1500, f: (k) => ({ sq: 1 - hold(k, 0.3) * 0.56, wide: 1 + sin(k * 10) * 0.04 * hold(k) }) },
  // 刺刺：气得浑身发抖，再垂下头
  { ms: 1350, f: (k) => (k < 0.45 ? { dx: sin(k * 90) * 0.04 } : { rot: hold((k - 0.45) / 0.55, 0.3) * 0.3, sq: 1 - hold((k - 0.45) / 0.55, 0.3) * 0.16 }) },
  // 板栗：蹦起来摔个屁股墩
  { ms: 1300, at: 0.4, cols: ["#edc692", "#a65a34"], f: (k) => { if (k < 0.4) return { y: sin(k / 0.4 * PI) * 0.6, rot: k * 0.8 }; const e = hold((k - 0.4) / 0.6, 0.2); return { rot: 0.32 * (1 - (k - 0.4) / 0.6), sq: 1 - e * 0.28 }; } },
  // 豆腐：塌下去，颤个不停
  { ms: 1450, f: (k) => { const e = hold(k, 0.25); return { sq: 1 - e * 0.34 + sin(k * 50) * 0.05 * e, dx: sin(k * 40) * 0.03 * e }; } },
  // 罐头：短路冒烟，一头栽倒
  { ms: 1500, at: 0.25, smoke: true, f: (k) => (k < 0.3 ? { dx: sin(k * 120) * 0.05 } : { rot: hold((k - 0.3) / 0.7, 0.22) * 1.35, y: hold((k - 0.3) / 0.7, 0.22) * 0.4 }) },
];

/** 收租、付大钱、赢小游戏、付不起、先到目的地、被人坑。 */
export type Cue = "rent" | "pay" | "win" | "broke" | "reach" | "hurt";
const SAY: Record<Cue, string[]>[] = [
  { rent: ["谢谢惠顾", "钱包又鼓了", "慢走，欢迎再来"], pay: ["先记账上行不行？", "就当交学费了"], win: ["承让承让", "手感来了"], broke: ["让我缓缓，从头再来"], reach: ["终点归我"], hurt: ["谁干的？", "这笔账我记下了"] },
  { rent: ["嗯？有钱进来了", "躺着也能收租", "钱放下，别吵我睡觉"], pay: ["困得没看路", "算了，睡醒再心疼"], win: ["一不小心就赢了", "赢了？那我接着睡"], broke: ["没钱了，正好补个觉"], reach: ["到了？那我躺会儿"], hurt: ["谁把我吵醒的？"] },
  { rent: ["汪！够买三根骨头", "多来几趟嘛", "尾巴停不下来了"], pay: ["我的骨头钱！", "呜，要饿肚子了"], win: ["快夸我快夸我", "我最棒，汪！"], broke: ["骨头全没了，呜"], reach: ["跑得快有肉吃"], hurt: ["是谁？我闻得出来"] },
  { rent: ["快点付，我赶时间", "一秒到账，痛快"], pay: ["走太快，没刹住", "气得我要打雷了"], win: ["还没热身就赢了", "你们太慢啦"], broke: ["没电了……"], reach: ["说到就到"], hurt: ["等着，回头劈你"] },
  { rent: ["欢迎光临，别空手走", "嘴甜归嘴甜，钱照收", "再住一晚嘛"], pay: ["给你给你，哼", "心都碎成三颗了"], win: ["甜的也能打", "三颗脑袋就是好使"], broke: ["签子都要当掉了"], reach: ["骨碌碌就滚到了"], hurt: ["你会后悔的哦"] },
  { rent: ["真的给我吗？谢谢", "热乎的钱，好香"], pay: ["呜，馅都被掏空了", "能不能少一点点？"], win: ["我居然赢了？", "开心得要鼓起来了"], broke: ["漏气了，我不行了"], reach: ["呼，终于到了"], hurt: ["别捏我呀"] },
  { rent: ["小钱，随便收收", "浪来了，钱也来了"], pay: ["钱嘛，随它漂走", "小场面，别慌"], win: ["随便玩玩", "墨镜一戴，谁都不爱"], broke: ["我干了，彻底干了"], reach: ["顺着水就漂到了"], hurt: ["墨镜都给我打歪了"] },
  { rent: ["年年高，租金也高", "恭喜发财，红包拿来"], pay: ["破财消灾，破财消灾", "这钱粘手，舍不得给"], win: ["好彩头，好彩头", "第一名被我粘住了"], broke: ["摔扁了，还能再捏"], reach: ["一步一步，高升喽"], hurt: ["大过年的，别闹"] },
  { rent: ["过路留钱，天经地义", "这条街归我管"], pay: ["钱袋子破了个洞", "下回先放个路障再走"], win: ["一枪命中", "西部第一快手"], broke: ["马也卖了，帽子也卖了"], reach: ["吁，到站了"], hurt: ["惹我？小心扎手"] },
  { rent: ["好球，进账", "全垒打，钱飞过来了"], pay: ["三振出局……", "这球没接住"], win: ["本垒打！", "球出场外啦"], broke: ["壳都赔进去了"], reach: ["安全上垒"], hurt: ["再来我可要炸了"] },
  { rent: ["谢谢你的捧场", "门票钱收到啦"], pay: ["我的心碎成豆花了", "嫩归嫩，不能这么宰呀"], win: ["掌声在哪里？", "今晚我是主角"], broke: ["碎了，拌点葱花吧"], reach: ["红毯走完了"], hurt: ["轻点，我很嫩的"] },
  { rent: ["入账，滴", "余额增加，心情加一"], pay: ["警告，钱包漏了", "系统很心疼"], win: ["计算无误", "程序早就写好了"], broke: ["电量耗尽，关机"], reach: ["抵达，滴滴"], hurt: ["已记录你的名字"] },
];
const told: Record<string, number> = {};
/** 挑一句，同一句不会连着说两次。p 是座位，说的是他选的那个人物的词。 */
export const line = (p: number, k: Cue) => { const l = SAY[worn(p)][k], id = `${p}${k}`; return l[(told[id] = ((told[id] ?? floor(Math.random() * l.length)) + 1) % l.length)]; };
