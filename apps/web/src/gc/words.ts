import { COVERS, EQUIPS, KINDS, PROMOS, SIDES, type Action, type Ask, type CoverId, type EquipId, type Answer, type Ev, type Kind, type PromoId, type Side, type View } from "../../../../packages/good-cop/src/engine.ts";

type Name = (i: number) => string;
const nth = (at: unknown) => `第 ${Number(at) + 1} 张`;
/** 别人要做什么 */
export function plan(a: Pick<Action, "k" | "by" | "seat" | "at" | "promo" | "gun">, targets: number[], name: Name): string {
  const who = name(a.by);
  switch (a.k) {
    case "inv": return `${who}要查${name(a.seat!)}的${nth(a.at)}底细`; case "arm": return `${who}要拿枪`; case "equip": return `${who}要拿装备`;
    case "shoot": return a.gun !== undefined ? `${who}让${name(a.gun)}的枪打${targets.map(name).join("和")}` : `${who}要开枪打${targets.map(name).join("和")}`; case "bite": return `${who}要咬${targets.map(name).join("和")}`;
    case "promo": return `${who}用晋升牌「${PROMOS[a.promo!].name}」`;
  }
}
/** 要我挑的时候，写明挑什么。返回：标题、不选时按钮上的字 */
export function asking(a: Ask, name: Name): { title: string; skip?: string; go: string } {
  const q = a.about === undefined ? "" : name(a.about);
  switch (a.why) {
    case "inv": return { title: `查${q}哪一张底细`, go: "查这张" }; case "more": return { title: `审讯官：再查${q}一张吗`, skip: "不查了", go: "查这张" }; case "spy": return { title: `间谍：查一张${q}的底细吗`, skip: "不查", go: "查这张" };
    case "share": return { title: "让谁也看看这张底细", skip: "不给别人看", go: "给他们看" }; case "steal": return { title: "拿自己哪张跟它换", skip: "不换", go: "换这张" };
    case "deal": return { title: `军火贩子：让${q}去拿一把枪吗`, skip: "不用", go: "让他拿枪" }; case "offer": return { title: `${q}请你去拿一把枪`, skip: "不拿", go: "去拿枪" };
    case "show": return { title: "翻开自己哪一张底细", go: "翻开这张" }; case "loan": return { title: "用手里的装备跟谁换枪", skip: "从桌上拿枪", go: "跟他换" }; case "aim": return { title: "枪瞄准谁", go: "瞄准" }; case "reaim": return { title: `让${q}瞄准谁`, go: "瞄准" };
    case "loot": return { title: "扒手：从谁手里抽装备", skip: "从牌堆拿", go: "抽他的" }; case "guard": return { title: "保镖：让谁来摸这张装备", skip: "自己摸", go: "让他摸" }; case "limit": return { title: "装备拿多了，弃掉哪张", go: "弃掉" };
    case "cover": return { title: "底细翻开了，卧底牌挪到哪张", go: "盖住这张" }; case "pierce": return { title: "穿甲弹：给谁再补一枪", skip: "不补", go: "补一枪" }; case "handover": return { title: "警长：枪交给谁", go: "交给他" };
    case "crateGun": return { title: "武器箱：拿一把枪瞄准谁", skip: "不拿枪", go: "拿枪瞄准" }; case "crateAim": return { title: "武器箱：改瞄准谁", skip: "不改", go: "瞄准" }; case "wandHide": return { title: "盖回自己哪张底细", skip: "不盖", go: "盖回这张" };
    case "saw": return { title: "电锯锯到首领了，让谁中枪", go: "让他中枪" }; case "serum": return { title: "点名哪一位首领", go: "点名" }; case "shield": return { title: "防暴盾：让谁替你挨这一枪", go: "推给他" }; case "boom": return { title: "爆裂弹：谁一起中枪", go: "带上他" };
    case "ambassador": return { title: "外交官：这张装备给谁", go: "给他" }; case "honor": return { title: "首领颁勋章，再给谁一枚", go: "颁给他" }; case "third": return { title: "晋升牌最多两张，换掉哪张", go: "不要这张" }; case "bagTo": return { title: `${q}的装备交给谁`, go: "交给他" };
    case "coroner": return { title: "用自己哪张去换", go: "换这张" }; case "push": return { title: `把什么交给${q}`, go: "交出去" }; case "maskTo": return { title: `${q}变回人，三张底细跟谁换`, go: "跟他换" }; case "cart": return { title: "送货员：挪谁的卧底牌", skip: "不挪", go: "挪到这张" };
    default: return { title: "请选一个", go: "就这个", ...(a.skip ? { skip: "不用了" } : {}) };
  }
}
/** 别人在想什么 */
export const thinking = (why: string, who: string) => `${who}${({ aim: "在挑瞄准谁", show: "在挑翻哪张底细", limit: "在挑弃哪张装备", shield: "在找人挡枪", inv: "在挑查哪张", cover: "在挪卧底牌", honor: "在颁勋章", third: "在挑晋升牌", offer: "在想要不要拿枪", handover: "在挑枪给谁" } as Record<string, string>)[why] ?? "在想"}`;
export const pickName = (id: string) => id === "yes" ? "" : id === "gun" ? "枪" : id === "hand" ? "装备" : id === "both" ? "枪和装备" : EQUIPS[id as EquipId]?.name ?? PROMOS[id as PromoId]?.name ?? KINDS[id as Kind] ?? id;
export const claim = (k: string) => k === "good" ? "是忠诚方" : k === "bad" ? "是变节方" : `是${KINDS[k as Kind]}`;
/** 说的话 */
export const spoken = (e: Ev, name: Name) => (e.at as number) < 0 ? `我看${e.q === e.p ? "我自己" : name(e.q as number)}${claim(e.k as string)}` : `${e.q === e.p ? "我" : name(e.q as number)}的${nth(e.at)}${claim(e.k as string)}`;
const names = (l: unknown, name: Name) => (l as number[]).map(name).join("、");
/** 牌桌中间的旁白，也写进记录 */
export function tell(e: Ev, name: Name): string | null {
  const w = name(e.p), q = e.q === undefined ? "" : name(e.q as number);
  switch (e.t) {
    case "deal": return "发底细"; case "turn": return `轮到${w}`; case "act": return plan({ ...(e as unknown as Action), by: e.p, seat: e.q as number, gun: e.gun === e.p ? undefined : e.gun as number | undefined }, e.to === undefined ? [] : [e.to as number], name);
    case "use": return `${w}用了「${EQUIPS[e.card as EquipId].name}」${e.tos ? "：" + names(e.tos, name) : e.slots ? "：" + [...new Set((e.slots as [number, number][]).map(x => name(x[0])))].join("、") : ""}`; case "skill": return `${w}用卧底本事「${COVERS[e.id as CoverId].name}」`;
    case "up": return `${w}翻开${nth(e.at)}：${KINDS[e.k as Kind]}`; case "down": return `${w}的${nth(e.at)}盖回去了`; case "mix": return `${w}盖着的底细打乱了`; case "swap": { const [a, i] = e.a as [number, number], [b, j] = e.b as [number, number]; return `${name(a)}的${nth(i)}和${name(b)}的${nth(j)}对换`; } case "swap3": return `${name(e.a as number)}和${name(e.b as number)}三张底细全换了`;
    case "peek": return e.k ? `${w}看到${q}的${nth(e.at)}：${KINDS[e.k as Kind]}` : `${w}看了${q}的${nth(e.at)}`; case "hand": return e.cards ? `${q}手里是${(e.cards as EquipId[]).map(c => EQUIPS[c].name).join("、")}` : `${w}看了${q}的装备`; case "flash": return `${w}的底细给大家看了一眼`; case "named": return `${w}拿着${KINDS[e.k as Kind]}`;
    case "draw": return `${w}摸了 ${e.c} 张装备`; case "gift": return `${w}的装备给了${q}`; case "toss": return `${w}弃掉「${EQUIPS[e.card as EquipId].name}」`; case "reshuffle": return "装备弃牌洗回牌堆";
    case "gun": return e.from === null || e.from === undefined ? `${w}拿了一把枪` : `${w}拿走${name(e.from as number)}的枪`; case "drop": return `${w}放下了枪`; case "aim": return e.to === e.p ? `${w}的手指着自己` : e.by === undefined ? `${w}瞄准${name(e.to as number)}` : `${w}改瞄准${name(e.to as number)}`;
    case "shot": return e.void ? `${w}这一枪被头盔挡住` : `${w}开枪打${names(e.to, name)}`; case "bite": return e.void ? `${w}没咬到` : `${w}咬了${names(e.to, name)}`; case "redirect": return `改由${name(e.to as number)}挨枪`;
    case "hit": return e.res === "wound" ? `${w}中枪，露出首领身份，受伤了` : e.res === "dead" ? `${w}又中一枪，倒下了` : e.res === "zombie" ? `${w}是僵尸，手转回去指着自己` : `${w}中枪`; case "wound": return null; case "heal": return `${w}的伤治好了`; case "out": return `${w}出局`; case "zombie": return `${w}变成僵尸`; case "revive": return `${w}回到场上`;
    case "worn": return `「${EQUIPS[e.card as EquipId].name}」放在${w}面前`; case "taint": return `${w}的${nth(e.at)}被做了手脚`; case "cover": return `${w}的卧底牌挪到${nth(e.at)}`; case "blown": return `${w}的卧底身份「${COVERS[e.id as CoverId].name}」暴露了`; case "coffee": return `${w}马上接着行动`; case "smoke": return "轮转方向反过来"; case "fizzle": return `${w}的行动做不成了，重新选`; case "rethink": return `${w}换一个行动`; case "rest": return `${w}没有能做的行动`; case "borrow": return `${w}让${q}替他行动`;
    case "medal": return `${w}得 ${e.c} 枚勋章`; case "promoted": return `${w}晋升「${PROMOS[e.id as PromoId].name}」`; case "say": return `${w}：${spoken(e, name)}`; case "end": return e.why === "both" ? `${w}一个人集齐两位首领` : `${SIDES[e.side as Side]}赢了`; default: return null;
  }
}
export const goal = (side: Side | null, zombies: boolean) => side === "honest" ? `打倒黑帮头目${zombies ? "，别让僵尸咬死探长" : ""}` : side === "crooked" ? `打倒探长${zombies ? "，别让僵尸咬死头目" : ""}` : "咬死受伤的首领";

// ── 动手前提醒 ──
const LEAD = (v: View, i: number) => v.players[i].cards.find(c => c.k === "agent" || c.k === "kingpin");
/** 我知道这个人的哪些底细 */
export function knownOf(v: View, me: number, i: number): string {
  if (i === me) return ""; const l = v.players[i].cards.flatMap(c => c.k ? [KINDS[c.as ?? c.k]] : []); return l.length ? `你知道他有${l.join("、")}` : "他的底细你一张都没看过";
}
/** 打倒这个人，会不会害了自己 */
function regret(v: View, me: number, i: number): string | null {
  const my = v.players[me], c = LEAD(v, i), hurt = !!c?.wound;
  if (i === me) return `挨打的是你自己。${c ? hurt ? "你已经受伤，再中一枪就输了" : "你会受伤" : v.opts.module === "zombies" ? "你会变成僵尸" : "你会出局"}`;
  if (my.side === "zombie") return null; const side = c ? c.k === "agent" ? "honest" : "crooked" : null;
  if (side) return side === my.side ? `他是${KINDS[c!.k!]}，和你一边。${hurt ? "他再中一枪，你们就输了" : "打伤他对你们没好处"}` : null;
  const l = v.players[i].cards.filter(x => x.k), same = l.filter(x => (x.as ?? x.k) === my.side); return same.length >= 2 ? `你知道他有两张${SIDES[my.side!].slice(0, 2)}，多半和你一边` : null;
}
/** 不能反悔、又容易吃亏的，返回要再问的话；没什么可提醒的返回 null。why 是行动、提问、装备或晋升牌的名字 */
export function careful(v: View, me: number, why: string, a: Answer): string | null {
  const my = v.players[me], slot = a.slots?.find(s => s[0] === me), seat = a.seats?.[0], own = slot && my.cards[slot[1]], lead = own && !own.up && (own.k === "agent" || own.k === "kingpin") ? KINDS[own.k] : null;
  switch (why) {
    case "shoot": case "bite": case "Sheriff": return my.aim === null ? null : regret(v, me, my.aim);
    case "Sharpshooter": case "saw": case "Machete": case "Crossbow": case "pierce": case "boom": return seat === undefined ? null : regret(v, me, seat);
    case "Deputy": { const at = seat === undefined ? null : v.players[seat].aim; return at === null ? null : regret(v, me, at); }
    case "inv": case "more": case "spy": case "Wiretap": case "Inspector": case "LabTechnician": case "SecurityWand": { const s = a.slots?.find(([i, at]) => v.players[i].cards[at].k); return s ? `第 ${s[1] + 1} 张你看过了，是${KINDS[v.players[s[0]].cards[s[1]].k!]}，再查看不到新东西` : null; }
    case "show": return lead ? `翻开${lead}，全场都会知道你是首领` : null;
    case "TruthSerum": case "Prosecutor": return !own ? null : lead ? `这是你自己的${lead}，翻开后全场都会知道` : "这是你自己的底细，翻开后全场都看得到";
    case "InspectionGloves": return seat === me ? "这会把你自己的底细给全场看" : null;
    case "WalkieTalkie": return seat === me ? "所有拿枪的人都会瞄准你" : null;
    case "Decoy": return "所有拿枪的人都会瞄准你";
    case "K9Unit": return seat === me ? "放下的是你自己的枪" : null;
    case "PlantedEvidence": return seat === me && !LEAD(v, me) ? "这会放在你自己面前，你可能会换到另一边" : null;
    case "ZombieSerum": return regret(v, me, me);
    default: return null;
  }
}
/** 有人正打我，我手里有能用的装备却点了「不用」 */
export function suffer(v: View, me: number): string | null {
  if (v.action?.k !== "shoot" && v.action?.k !== "bite" || !v.action.targets?.includes(me)) return null;
  return `这一下打的是你，真的不用装备？${LEAD(v, me)?.wound ? "你再中一枪就输了" : LEAD(v, me) ? "你会受伤" : v.opts.module === "zombies" ? "你会变成僵尸" : "你会出局"}`;
}
