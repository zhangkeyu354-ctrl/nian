import { CARDS } from "../../../../packages/mascarade/src/data.ts";
import type { Log, View } from "../../../../packages/mascarade/src/engine.ts";
import type { MqSnapshot } from "../../../../packages/mascarade/src/protocol.ts";

export const short = (name: string) => name.replace(/^电脑·/, "");
export type Who = (player: number) => string;
export const namer = (snap: MqSnapshot, me: number): Who => p => p === me ? "你" : p >= snap.players.length ? "中间的面具" : short(snap.players[p]?.name ?? "");
const role = (r: keyof typeof CARDS) => CARDS[r].name;
/** 桌子中间那句话：现在发生什么 */
export function tell(v: View, who: Who, me: number, real: boolean | null): [string, string?] {
  const at = (pos: number) => pos < v.n ? who(v.who[pos]) : "中间的面具", f = v.fx, c = v.claim, mine = v.who[v.turn] === me;
  switch (v.phase) {
    case "memo": return ["记住谁戴着什么", "待会儿全部盖上"];
    case "act": return mine ? ["轮到你了", v.count < 4 ? "前四个回合只能换面具" : v.barred.includes(me) ? "上一回合你的面具亮过，这回合不能自称" : "三件事选一件"] : [`轮到${at(v.turn)}`, v.count < 4 ? `前四个回合只能换面具，还剩 ${4 - v.count} 个` : undefined];
    case "swap": if (f?.k !== "swap") return [""]; return [f.by === f.a ? `${at(f.a)}和${at(f.b)}` : `${at(f.by)}拿走${at(f.a)}、${at(f.b)}的面具`, v.who[f.by] === me && real !== null ? real ? "这次真的换了" : "这次没有换" : "手帕底下，换没换？"];
    case "look": return mine ? ["看清楚了吗"] : [`${at(v.turn)}在看自己的面具`];
    case "claim": return [`${at(c!.by)}：我是${role(c!.role)}`];
    case "poll": return v.who[c!.asking!] === me ? [`${at(c!.by)}说自己是${role(c!.role)}`, "你信吗？"] : [`问${at(c!.asking!)}`, `${at(c!.by)}说自己是${role(c!.role)}`];
    case "said": { const p = Array.from({ length: v.n - 1 }, (_, i) => (c!.by + 1 + i) % v.n).filter(x => c!.said[x] !== null).pop()!; return [c!.said[p] ? `${at(p)}：我才是${role(c!.role)}` : `${at(p)}让过`]; }
    case "reveal": { const good = v.open.filter(p => !v.liars.includes(p)); return [good.length ? `${good.map(at).join("、")}是真的${role(c!.role)}` : `没有一个是${role(c!.role)}`, v.liars.length ? `${v.liars.map(at).join("、")}说错了` : undefined]; }
    case "pick": return v.who[v.picking!.by] === me ? ["选人", CARDS[v.picking!.role].text] : [`${at(v.picking!.by)}在选人`, `${role(v.picking!.role)}：${CARDS[v.picking!.role].text}`];
    case "peek": return f?.k === "peek" ? v.who[f.by] === me ? ["换不换？"] : [`${at(f.by)}在偷看`, `自己和${at(f.at)}的面具`] : [""];
    case "guess": { const g = v.guess!; return v.who[g.at] === me ? [g.role === "guru" ? "猜猜你自己是谁" : `猜${at(g.by)}藏了几枚`] : [`${at(g.at)}在猜`, g.role === "guru" ? "自己是谁" : `${at(g.by)}藏了几枚`]; }
    case "show": return v.who[v.shown!] === me ? ["大家正看着你的面具", "只有你看不到"] : [`记住${at(v.shown!)}的面具`, "本人看不到"];
    case "fx": {
      if (f?.k !== "power") return [""]; const n = f.coins.filter(x => x.to === f.by[0]).reduce((a, x) => a + x.n, 0), name = at(f.by[0]), title = role(f.role);
      if (f.note === "skip") return [`${name}决定不换`]; if (f.note === "none") return [`${title}没起作用`, f.role === "cheater" ? "还不到 10 枚" : f.role === "judge" ? "法院是空的" : f.role === "beggar" ? "没有人更有钱" : "已经有 10 枚了"];
      if (f.role === "sorceress") return [`${name}和${at(f.at!)}`, "对换了全部的钱"]; if (f.role === "cheater") return [`${name}有 10 枚，直接赢了`]; if (f.role === "peasant" && f.by.length > 1) return ["两个农民都在", "各拿 2 枚"];
      return [`${title} +${n}`, `${name}${f.role === "trickster" ? `从${at(f.at!)}那里` : f.role === "thief" ? "从左右两边" : f.role === "judge" ? "从法院" : f.role === "beggar" ? "讨了一圈" : f.role === "puppeteer" ? "向两个人" : "从银行"}拿了 ${n} 枚`];
    }
    case "told": if (f?.k === "seats") return [`${at(f.a)}和${at(f.b)}换了座位`, "面具和钱留在原位"]; if (f?.k !== "told") return [""]; return f.role === "guru" ? [f.ok ? `${at(f.at)}猜对了` : `${at(f.at)}猜错了`, f.ok ? `真的是${role(f.real)}` : `说是${role(f.said)}，其实是${role(f.real)}`] : [f.ok ? `${at(f.at)}猜中了` : `${at(f.at)}没猜中`, `藏了 ${f.real} 枚，归${f.ok ? at(f.at) : at(f.by)}`];
    case "fine": return ["说错的罚 1 枚", "放进法院"];
    case "over": return ["舞会结束"];
  }
}
export function logLine(l: Log, who: Who): string {
  const a = who(l.who), r = l.role ? role(l.role) : "", b = l.to !== undefined ? who(l.to) : "", n = l.n ?? 0;
  switch (l.k) {
    case "swap": return l.role === "fool" ? `${a}（弄臣）动了${b}和${who(n)}的面具` : l.role === "spy" ? `${a}（间谍）和${b}，换没换不知道` : `${a}和${b}，换没换不知道`;
    case "look": return l.role === "spy" ? `${a}（间谍）看了自己和${b}的面具` : `${a}看了自己的面具`;
    case "claim": return `${a}自称${r}`; case "deny": return `${a}也说自己是${r}`; case "true": return `${a}是真的${r}`; case "false": return `${a}说错了`;
    case "power": return `${a}用了${r}${n ? `，拿到 ${n} 枚` : ""}`; case "coins": return l.role === "sorceress" ? `${a}和${b}对换了钱` : l.role === "puppeteer" ? `${a}（操偶师）收了 ${n} 枚` : `${a}（${r}）拿了${b} ${n} 枚`;
    case "seats": return `${b}和${who(n)}换了座位`; case "show": return `${b}的面具给大家看过了`; case "guess": return l.role ? `${a}猜自己是${r}，${l.ok ? "猜对了" : `猜错付 ${n} 枚`}` : `${a}猜 ${n} 枚，${l.ok ? "中了" : "没中"}`; case "end": return "舞会结束";
  }
}
