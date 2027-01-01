import { EDITION, ROLES, type Role } from "../../../../packages/millions/src/data.ts";
import { targetOf, type Log, type View } from "../../../../packages/millions/src/engine.ts";
import type { BwSnapshot } from "../../../../packages/millions/src/protocol.ts";
export const short = (name: string) => name.replace(/^电脑·/, "");
export type Who = (p: number) => string;
export const namer = (snap: BwSnapshot, me: number): Who => p => p === me ? "你" : short(snap.players[p]?.name ?? "");
const role = (r: Role) => ROLES[r].name, list = (v: View, who: Who, slots: number[]) => [...new Set(slots.map(i => who(v.slots[i].who)))].join("、");
/** 舞台上那句话：现在发生什么。第二句是补充 */
export function tell(v: View, who: Who, me: number): [string, string?] {
  const lead = who(v.leader), c = v.call, e = v.rules.edition, slots = v.slots.filter(x => x.fate === "in").length;
  switch (v.phase) {
    case "target": return [`第 ${v.round + 1} 轮`];
    case "choose": return v.mine || me < 0 ? ["等大家选好身份", `选好 ${v.chosen.filter(Boolean).length} / ${v.n}`] : [v.n === 3 ? "挑两个身份" : "挑一个身份"];
    case "line": return ["这些人都来了", "翻开的是全部身份，只有一张盖着"];
    case "say": return v.waiting.includes(me) ? ["轮到你报身份", "可以说谎"] : [`${who(v.waiting[0])}在报身份`, "真假自己判断"];
    case "talk": return slots ? ["谈判", v.ready[me] ? `等其他人谈完` : "同样的身份都留下，就一起出局"] : ["都走光了"];
    case "vote": return [`${lead}提议结束谈判`, `同意 ${v.votes?.filter(Boolean).length ?? 0} 票，要 ${Math.ceil((v.rules.votes === "all" ? v.n : new Set(v.slots.filter(x => x.fate === "in").map(x => x.who)).size) / 2)} 票`];
    case "close": return ["都别动", "一个个亮身份"];
    case "name": { const by = v.slots[c!.slots[0]].who; return by === me ? [`你是${role(c!.role)}`, "点掉一种身份"] : [`${who(by)}是${role(c!.role)}`, "正在点名"]; }
    case "steal": { const by = v.slots[c!.slots[0]].who; return by === me ? ["你要偷谁", "点一个亮着的人，拿 2M"] : [`${who(by)}是精神师`, "正在挑人下手"]; }
    case "call": {
      if (!c) return [""]; const name = role(c.role), names = list(v, who, c.slots), got = c.cash.filter(x => typeof x.to === "number").reduce((a, x) => a + x.n, 0);
      if (c.kind === "none") return [name, "没有人"];
      if (c.kind === "clash") return [`${c.slots.length} 个${name}撞上了`, c.role === "brute" ? e === "new" ? `${names}各拿 2M，一起出局` : `${names}出局，拿回入场金` : `${names}一起出局`];
      if (c.kind === "named") return [`${name}被点名了`, `${names}出局${c.role === "brute" ? e === "new" ? "，照样拿 2M" : "，拿回入场金" : ""}`];
      if (c.named) { const hit = v.slots.flatMap((x, i) => x.fate === "named" && x.role === c.named ? [i] : []); return [`点掉${role(c.named)}`, e === "old" ? "这个身份最后才亮" : hit.length ? `${list(v, who, hit)}出局${c.named === "brute" ? "，照样拿 2M" : ""}` : "没有人是这个身份"]; }
      switch (c.role) {
        case "acrobat": return [`${names}是杂技师`, `先拿走 ${got}M`]; case "brute": return [`${names}是打手`, e === "new" ? `拿走 ${got}M，不分赃` : c.threat ? "拿到一张威吓卡" : "威吓卡发完了"];
        case "mentalist": return [`${names}是精神师`, c.at === undefined ? "没有人能偷" : `从${who(v.slots[c.at].who)}那里偷了 ${got}M`]; case "brain": return [`${names}是军师`, `赃款加 ${targetOf(e, v.target).face}M`];
        case "driver": return [`${names}是司机`, e === "new" ? `收车费 ${got}M` : "分赃时每份收 1M"]; case "crook": return [`${names}是骗子`, "分赃时找打手要 2M"]; case "mastermind": return [`${names}是策划`, "战利品加 2M"]; default: return [`${names}是${name}`];
      }
    }
    case "split": case "tally": { const s = v.split!; if (s.kind === "nobody") return ["没有人留下", e === "new" ? v.rules.empty === "carry" ? "赃款留到下一轮" : "赃款归银行" : "这趟白跑了"]; if (s.kind === "solo") return [`只剩${e === "new" ? "技师" : "告密者"}`, e === "new" ? "罚 5M，赃款作废" : "罚 3M，没有战利品"]; return [`每份 ${s.each}M`, `${s.loot}M 分 ${s.count} 份${s.rest ? e === "new" ? `，银行补 ${s.rest}M` : `，余 ${s.rest}M 归公` : ""}`]; }
    case "over": return ["收工"];
  }
}
export function logLine(l: Log, v: View, who: Who): string {
  const a = l.who === undefined ? "" : who(l.who), b = l.to === undefined ? "" : who(l.to), r = l.role ? role(l.role) : "", n = l.n ?? 0, e = v.rules.edition;
  switch (l.k) {
    case "target": return `目标：${targetOf(e, l.id!).name}，${a}当领队`; case "say": return l.role ? `${a}说自己是${r}` : `${a}没说自己是谁`; case "deal": return `${a}收了 ${n}M，退出`; case "quit": return `${a}自己退出`; case "peek": return `${a}用威吓卡看了${b}的身份`; case "vote": return l.kind === "yes" ? "表决通过，谈判结束" : "表决没通过，接着谈";
    case "call": return l.kind === "none" ? `${r}：没有人` : l.kind === "clash" ? `${n} 个${r}撞上，一起出局` : l.kind === "named" ? `${r}被点名出局` : l.kind === "name" ? `${a}（${r}）点掉${role(l.named!)}` : l.kind === "steal" ? `${a}（精神师）从${b}那里偷了 ${n}M` : `${a}是${r}${n ? `，${l.role === "brain" ? "赃款加" : "拿"} ${n}M` : ""}`;
    case "split": return l.kind === "nobody" ? "没有人留下" : l.kind === "solo" ? `只剩${e === "new" ? "技师" : "告密者"}，罚钱` : `分赃，每份 ${n}M`; case "end": return "收工";
  }
}
export const why = (v: View) => v.over!.why === "goal" ? `有人攒到了 ${EDITION[v.rules.edition].goal}M` : `${EDITION[v.rules.edition].rounds} 轮打完，钱最多的赢`;
