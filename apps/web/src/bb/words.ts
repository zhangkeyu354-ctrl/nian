import { CHALLENGES, CONS, GEARS, MISSIONS, mission, radarSeats, RED, ROLES, YEL, type Ask, type ConsId, type Ev, type GearId, type Role, type Tag, type View } from "../../../../packages/bomb-busters/src/engine.ts";

export const say = (v: number) => v === YEL ? "黄线" : v === RED ? "红线" : String(v);
export type Name = (i: number) => string;
/** 「小月左起第 5 根」；一个人有两架时说清是哪一架 */
export function spot(v: View, stand: number, at: number, name: Name) {
  const x = v.stands[stand]; if (!x) return ""; const own = v.players[x.seat].stands; return `${name(x.seat)}${own.length > 1 ? own.indexOf(stand) ? "下面那架" : "上面那架" : ""}左起第 ${at + 1} 根`;
}
export const spotOf = (v: View, id: number, name: Name) => { const i = v.stands.findIndex(x => x.wires.some(w => w.id === id)); return i < 0 ? "" : spot(v, i, v.stands[i].wires.findIndex(w => w.id === id), name); };
export const tagText = (t: Tag) => t.k === "n" ? t.v === YEL ? "黄" : String(t.v) : t.k === "not" ? "非" + t.v : t.k === "par" ? t.v ? "单" : "双" : "×" + t.v;
export const tagSay = (t: Tag) => t.k === "n" ? `是 ${say(t.v)}` : t.k === "not" ? `不是 ${t.v}` : t.k === "par" ? `是${t.v ? "单数" : "双数"}` : `这个数在这一架上有 ${t.v} 根`;
export const sideText = (t: { k: string; v: number }) => t.k === "none" ? `没有 ${say(t.v)}` : t.k === "not" ? `不是 ${t.v}` : t.k === "red" ? `红线在 ${t.v} 后面` : `有 ${say(t.v)}`;
const WITH: Record<string, string> = { double: "双头探测器", triple: "三头探测器", "3": "三头探测器", "5": "全架探测器" };
type At = { stand: number; at: number; id: number }[];

export function tell(e: Ev, v: View, name: Name): string | null {
  const who = e.p >= 0 ? name(e.p) : "", at = e.at as At, where = (l: At) => l.length === 1 ? spot(v, l[0].stand, l[0].at, name) : `${name(v.stands[l[0].stand].seat)}的 ${l.length} 根线`, n = e.v as number, gear = (id: unknown) => GEARS[id as GearId]?.name ?? "一件装备";
  switch (e.t) {
    case "deal": return `第 ${e.id} 关「${mission(e.id as number).name}」，${who}当队长`; case "go": return "开始拆弹"; case "turn": return v.id === 10 ? "谁想好了谁剪" : v.id === 45 ? "翻一张牌，谁来剪" : `轮到${who}`;
    case "try": return `${who}${e.with ? `用${WITH[e.with as string]}` : e.xy ? "用二选一射线" : ""}指着${where(at)}：是 ${say(e.val as number)}${e.val2 ? ` 或 ${e.val2}` : ""}`;
    case "point": return `${who}一次指出 ${at.length} 根：都是${e.val === RED || e.val === YEL ? "" : " "}${say(e.val as number)}`;
    case "cut": return e.kind === "red" ? `${who}亮出剩下的线，全是红线` : e.kind === "solo" ? `${who}一个人剪完${e.val === YEL ? "" : " "}${say(e.val as number)}` : e.kind === "zap" ? `分解枪抽到 ${e.val}，这个数全部剪掉` : e.kind === "special" ? `全部说对，一次剪掉${e.val === YEL || e.val === RED ? "" : " "}${say(e.val as number)}` : `剪中了，是 ${say(e.val as number)}`;
    case "miss": return e.said === RED ? "不全是红线" : `没中，不是 ${say(e.said as number)}`; case "saved": return "碰到红线，稳定器挡住了"; case "mute": return "这关剪错了不放提示";
    case "hint": { const t = e.tag as Tag, w = spot(v, e.stand as number, e.at as number, name); return e.said ? `${w}${tagSay(t)}${v.id === 50 ? "，自己记住" : "，提示牌用完了，自己记住"}` : `${who}说：${w}${tagSay(t)}`; }
    case "aside": return `${who}公开：${sideText(e.tag as { k: string; v: number })}`; case "dial": return (e.d as number) > 0 ? `引爆盘退回 ${e.d} 格` : `引爆盘走了 ${-(e.d as number)} 格${(e.left as number) > 0 ? `，还剩 ${e.left} 格` : ""}`;
    case "valid": return `${n} 全部剪完`; case "open": return `「${gear(e.id)}」能用了`; case "newGear": return `多了一件「${gear(e.id)}」`; case "again": return "所有用过的装备都能再用一次"; case "use": return `${who}用了「${gear(e.id)}」${e.seats ? `，${(e.seats as number[]).map(name).join("和")}的随身装备又能用了` : ""}`; case "skill": return `${who}用了「${ROLES[e.role as Role].name}」`;
    case "radar": { const yes = radarSeats(e, v.players), who2 = yes.flatMap((y, i) => y ? [name(i)] : []), no = yes.flatMap((y, i) => !y ? [name(i)] : []); return `雷达找 ${n}：${who2.length ? who2.join("、") + "有" : "无人有"}${no.length && who2.length ? "；" + no.join("、") + "没有" : ""}`; }
    case "tie": return `${who}挂了标签：这两根${e.k === "eq" ? "一样" : "不一样"}`; case "offer": return `${who}想和${name(e.q as number)}换一根线`; case "swap": return `${who}和${name(e.q as number)}换了一根线`; case "hook": return `${who}从${name(e.q as number)}那里勾来一根线`; case "grab": return `${who}从纳诺那里拿到一根线`; case "coffee": return `${who}喝咖啡，下一个是${name(e.q as number)}`;
    case "nano": return `纳诺走到 ${e.pos || "起点"}`; case "walk": return `纳诺走到 ${n}`; case "turnaround": return `纳诺转向${e.dir === 1 ? "右边" : "左边"}`; case "top": return n ? `翻开数字牌 ${n}` : null; case "who": return `${who}点名：${name(e.q as number)}来剪 ${n}`; case "snip": return `${who}抢到了，来剪 ${n}`; case "nothave": return `${who}没有 ${n}`;
    case "num": return `数字牌 ${n} 翻过去`; case "math": return `${e.a} ${(e.a as number) + (e.b as number) === n ? "加" : "减"} ${e.b} 等于 ${n}`; case "oxy": return e.full ? "氧气补满了" : e.lost ? `${who}剪完了，剩下的氧气作废` : e.to !== undefined ? `${who}交给${name(e.to as number)} ${-n} 瓶氧气` : n < 0 ? `${who}用掉 ${-n} 瓶氧气` : `${who}拿到 ${n} 瓶氧气`;
    case "cons": return e.c ? `新约束：${CONS[e.c as ConsId].name}` : "没有约束了"; case "took": return `${who}的约束：${CONS[e.c as ConsId].name}`; case "freed": return `${who}守不住约束，以后不用守了`; case "rotate": return `所有约束往${e.d === "left" ? "左" : "右"}转一位`; case "accuse": return `${who}指认：短板是${name(e.q as number)}，约束是「${CONS[e.c as ConsId].name}」${e.ok ? "。说对了" : "。没说对"}`; case "weak": return e.ok ? `${who}就是短板，约束解除` : `短板是${who}，约束是「${CONS[e.cons as ConsId].name}」，全部作废`;
    case "chal": return `完成挑战「${CHALLENGES[e.id as number].name}」`; case "tick": return null; case "cup": return `得到一杯咖啡，现在有 ${e.c} 杯`; case "link": return `${who}连上了新的一组`; case "heart": return e.auto ? `${who}的那架剪完了，心自动挪过去` : `${who}把心放到${v.players[e.p].stands.indexOf(e.stand as number) ? "下面" : "上面"}那架`; case "side": return `箭头指着${e.end ? "右" : "左"}边那头`;
    case "laid": return `${who}暗放了一张数字牌`; case "bet": return `${who}放的是 ${n}，${e.hit ? "猜中了" : "没猜中"}`; case "card": return `${who}把数字牌 ${n} 交给${name(e.to as number)}`; case "gift": return `${who}挑了 ${say(n)} 的提示${e.to === e.p ? "" : `给${name(e.to as number)}`}`; case "line": return `翻出 ${(e.l as number[]).length} 个提示，轮着挑`; case "unused": return `${who}没有 ${n}，这张没用上`; case "lost": return `又过一轮，丢掉一${e.id ? `件「${gear(e.id)}」` : "张数字牌"}`; case "refresh": return "数字牌重新亮起来";
    case "skip": return e.kind === "free" ? `${who}没有能剪的，跳过` : `${who}${e.chosen ? "决定跳过" : "没有能剪的，跳过"}`; case "helper": return `只剩各自的黄线，由${who}来指`; case "steady": return "稳定器挡住了，引爆盘不动"; case "dud": return `分解枪抽到 ${n}，没有能剪的`; case "foul": return "有人说了数字"; case "boom": return "炸弹爆炸了"; case "win": return "炸弹拆掉了"; default: return null;
  }
}
/** 输了的原因，写在结算页 */
export function why(v: View, name: Name): string {
  const r = v.result!, who = r.seat !== undefined ? name(r.seat) : "";
  return ({ win: `「${mission(v.id).name}」过关`, red: `${who}剪到了红线`, dial: "引爆盘走到头了", nano: "纳诺走到了 12", back: "引爆盘退过了起点", rookie: `${who}剪错了，这关他一错就炸`, flip: v.id === 38 || v.id === 56 || v.id === 64 ? `${who}看不见的那根线猜错了` : `${who}剪错了`, special: `${who}指的线里有一根不对`, time: "时间到了", stuck: `${who}手里只剩不能剪的线`, idle: "一整圈都没有人能剪", order: `${who}手里只有红线`, cards: `${who}的线剪完了，面前还有亮着的数字牌`, nanoLeft: "纳诺肚子里还有线，已经没人能剪了" } as Record<string, string>)[r.why] ?? "";
}
export interface Words { title: string; go: string }
export function asking(v: View, a: Ask, name: Name): Words {
  const wire = "放在这根前面";
  switch (a.k) {
    case "hint": return a.tag === "none" ? { title: `挑一个你${v.players[a.seat].stands.length > 1 ? `${v.players[a.seat].stands.indexOf(a.from!) ? "下面" : "上面"}那架` : "手里"}没有的，告诉大家`, go: "公开：我没有" } : a.tag === "not" ? { title: `放一个假提示：选一根线，再选一个它不是的数字${a.left ? "。还有一个" : ""}`, go: "放假提示" } : { title: a.tag === "par" ? "选一根蓝线，告诉大家它是单数还是双数" : a.tag === "cnt" ? "选一根蓝线，告诉大家这个数有几根" : "选一根蓝线，告诉大家它是几", go: wire };
    case "pickCut": return { title: `说中了。选一根${a.v2 ? ` ${a.v} 或 ${a.v2}` : ` ${say(a.v!)}`} 剪掉`, go: "剪这根" }; case "pickHint": return { title: `没有 ${a.v}。选一根放提示`, go: wire }; case "swap": return { title: "有人递来一根线。选一根还给他", go: "换这根" };
    case "token": return { title: a.seats![0] === a.seat ? "挑一个提示，放到自己对的线前面" : `挑一个提示送给${name(a.seats![0])}`, go: a.seats![0] === a.seat ? "拿" : "送出" }; case "place": return { title: `把 ${say(a.v!)} 的提示放在哪根前面`, go: wire }; case "stand": return { title: "从纳诺那里拿到一根线，插进哪一架", go: "插进" };
    case "side": return { title: "箭头放在哪一头？牌要从那头剪起", go: "箭头指" }; case "who": return { title: `谁来剪 ${a.v}？自己决定，不能商量`, go: `点名剪 ${a.v}` }; case "bet": return { title: `猜${name(v.actor)}会剪几，暗放一张。猜中引爆盘多走一格，放你觉得他不会剪的`, go: "暗放" }; case "card": return { title: a.must ? "你的线剪完了，送出最后一张数字牌" : "挑一张亮着的数字牌，送给队友", go: "送出" };
    case "cell": return { title: `${say(a.v!)} 划掉哪一格`, go: "划这格" }; case "link": return { title: "再连上一组", go: "连这组" }; case "heart": return { title: "你的心放在哪一架？对方只能剪那一架", go: "心放在" }; case "cons": return { title: "挑一张约束，整关都要遵守", go: "挑" }; case "rotate": return { title: "新的一轮。要不要把所有约束转一位？先和大家商量", go: "" }; case "face": return { title: "纳诺接下来朝哪边？只能剪它面前的数字", go: "朝" };
  }
}
export const thinking = (v: View, a: NonNullable<View["asking"]>, name: Name) => { const w = name(a.seat); return ({ hint: `${w}在放提示`, pickCut: `说中了，等${w}选剪哪根`, pickHint: `没中，等${w}放提示`, swap: `等${w}选一根换回去`, token: `${w}在挑提示`, place: `${w}在放提示`, stand: `${w}在插线`, side: `${w}在放箭头`, who: `${w}在想点谁来剪 ${v.top}`, bet: `${w}在猜${name(v.actor)}会剪几`, card: `${w}在送数字牌`, cell: `${w}在划格子`, link: `${w}在连线`, heart: `${w}在放心`, cons: `${w}在挑约束`, rotate: `${w}在决定要不要转约束`, face: `${w}在给纳诺选方向` } as Record<string, string>)[a.k]; };
/** 能不能开这一关 */
export const people = (id: number) => { const m = mission(id); return m.max === 2 ? "只能两个人" : m.min === 3 ? "三到五个人" : "两到五个人"; };
export const chapter = (box: number) => MISSIONS.filter(m => m.box === box);
