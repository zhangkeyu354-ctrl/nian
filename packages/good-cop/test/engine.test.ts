import { describe, expect, it } from "vitest";
import { apply, COVER_IDS, deckOf, EQUIP_IDS, EQUIPS, GEAR, handLimit, MIX, MODULE_IDS, PROMO, PROMO_IDS, setup, sideOf, targetsOf, viewFor, waiting, type Answer, type CoverId, type EquipId, type Kind, type Module, type Move, type PromoId, type State } from "../src/engine.ts";
import { botMove, botSay, moves, safeMove } from "../src/bot.ts";
import { beatMs } from "../src/show.ts";

const rng = (a: number) => (n: number) => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return Math.floor(((t ^ t >>> 14) >>> 0) / 4294967296 * n); };
const zero = () => 0;
const K: Record<string, Kind> = { h: "honest", c: "crooked", A: "agent", K: "kingpin" };
/** 摆一个固定局面："Ahc" 是一个人的三张；大家都已准备好，轮到 0 号 */
function table(rows: string[], module: Module = "base"): State {
  const s = setup(rows.length, { module, smuggler: true, firstPromo: false }, rng(5), 0); let id = 0;
  rows.forEach((r, i) => { const p = s.players[i]; p.cards = [...r].map(x => ({ id: id++, k: K[x], up: false })); p.hand = []; p.cover = null; p.knows = []; }); s.deck = ["Coffee", "SmokeGrenade", "Disguise", "Wiretap", "Taser", "K9Unit"]; s.discard = [];
  rows.forEach((_, i) => apply(s, i, { type: "READY" }, zero)); return s;
}
const FIVE = ["Ahc", "Kcc", "hhc", "cch", "hhh"];
const go = (s: State, i: number, m: Move) => apply(s, i, m, zero);
const say = (s: State, a: Answer | null) => go(s, s.ask!.seat, { type: "ANSWER", id: s.ask!.id, answer: a });
const use = (s: State, i: number, card: EquipId, first?: Answer) => { s.players[i].hand = [card]; return go(s, i, { type: "USE", card, ...(first ? { first } : {}) }); };
const arm = (s: State, i: number, aim: number) => { s.players[i].gun = { aim, hot: -1 }; };
const shoot = (s: State, i = 0) => go(s, i, { type: "ACT", a: "shoot" });
/** 走到下一个人 */
const until = (s: State, seat: number) => { for (let k = 0; k < 60 && !(s.step === "act" && s.actor === seat && !s.ask); k++) { const w = waiting(s)[0], m = safeMove(viewFor(s, w), zero); go(s, w, s.step === "act" ? { type: "ACT", a: "equip", ...(s.players[w].cards.some(c => !c.up) ? { at: s.players[w].cards.findIndex(c => !c.up) } : {}) } : m!); } expect(s.actor).toBe(seat); };

describe("发牌", () => {
  it.each([4, 5, 6, 7, 8])("%i 人：每人三张，两张首领不在同一个人手里，数目对得上", n => {
    for (let k = 0; k < 60; k++) {
      const s = setup(n, { module: "base", smuggler: false, firstPromo: false }, rng(k * 31 + n)), all = s.players.flatMap(p => p.cards.map(c => c.k)); expect(all).toHaveLength(n * 3);
      expect(all.filter(x => x === "agent")).toHaveLength(1); expect(all.filter(x => x === "kingpin")).toHaveLength(1); expect(s.spare).toBe(MIX[n] * 2 + 2 - n * 3); expect(s.players.every(p => p.cards.filter(c => c.k === "agent" || c.k === "kingpin").length < 2 && p.hand.length === 1)).toBe(true);
    }
  });
  it("装备张数照牌表：基础 19 张，其余各加自己那一套", () => { expect(MODULE_IDS.map(m => deckOf(m).length)).toEqual([19, 22, 29, 27]); expect(deckOf("base").filter(x => x === "Defibrillator")).toHaveLength(2); });
  it("走私客默认不混进来，潜伏时每人一张不重样", () => { for (let k = 0; k < 40; k++) { const s = setup(8, { module: "undercover", smuggler: false, firstPromo: false }, rng(k)), ids = s.players.map(p => p.cover!.id); expect(new Set(ids).size).toBe(8); expect(ids).not.toContain("Smuggler"); } });
  it("晋升：每人一枚勋章；带着以前的晋升牌接着玩", () => { const s = setup(4, { module: "promoted", smuggler: false, firstPromo: false }, rng(1), 0, [{ promos: ["Sheriff"], medals: 1 }, { promos: [], medals: 0 }, { promos: [], medals: 1 }, { promos: [], medals: 1 }]); expect(s.players.map(p => p.medals)).toEqual([1, 0, 1, 1]); expect(s.promoDeck).not.toContain("Sheriff"); expect(setup(4, { module: "promoted", smuggler: false, firstPromo: true }, rng(1)).players.every(p => p.promos.length === 1 && p.medals === 1)).toBe(true); });
});

describe("四种行动", () => {
  it("调查：只有自己看到，翻开的不能查", () => { const s = table(FIVE); go(s, 0, { type: "ACT", a: "inv", seat: 1, at: 0 }); expect(viewFor(s, 0).players[1].cards[0]).toMatchObject({ up: false, k: "kingpin", seen: true }); expect(viewFor(s, 2).players[1].cards[0].k).toBeNull(); expect(JSON.stringify(viewFor(s, 2))).not.toContain("kingpin"); expect(s.actor).toBe(1); s.players[2].cards[0].up = true; expect(() => go(s, 1, { type: "ACT", a: "inv", seat: 2, at: 0 })).toThrow(); expect(() => go(s, 1, { type: "ACT", a: "inv", seat: 1, at: 0 })).toThrow(); });
  it("拿枪：先翻一张，再瞄准别人，不能瞄自己", () => { const s = table(FIVE); go(s, 0, { type: "ACT", a: "arm", at: 1 }); expect(s.players[0].cards[1].up).toBe(true); expect(s.ask).toMatchObject({ why: "aim", seats: [1, 2, 3, 4] }); expect(() => say(s, { seats: [0] })).toThrow(); say(s, { seats: [3] }); expect(s.players[0].gun!.aim).toBe(3); expect(s.actor).toBe(1); /* 刚瞄过就不再问一遍 */ });
  it("手里早就有枪：做完行动，回合最后能改瞄", () => { const s = table(FIVE); arm(s, 0, 3); go(s, 0, { type: "ACT", a: "inv", seat: 2, at: 0 }); expect(s.step).toBe("aim"); go(s, 0, { type: "AIM", seat: 2 }); expect(s.players[0].gun!.aim).toBe(2); expect(s.actor).toBe(1); });
  it("拿装备：翻一张，手里最多一张，多的自己挑着弃", () => { const s = table(FIVE); s.players[0].hand = ["Blackmail"]; go(s, 0, { type: "ACT", a: "equip", at: 2 }); expect(s.ask).toMatchObject({ why: "limit", k: "pick" }); say(s, { pick: "Blackmail" }); expect(s.players[0].hand).toEqual(["K9Unit"]); expect(s.discard).toEqual(["Blackmail"]); expect(s.actor).toBe(1); });
  it("底细全翻开以后照样能拿枪、拿装备", () => { const s = table(FIVE); s.players[0].cards.forEach(c => { c.up = true; }); go(s, 0, { type: "ACT", a: "equip" }); expect(s.players[0].hand).toHaveLength(1); });
  it("八把枪拿完就不能再拿", () => { const s = table([...FIVE, "chh", "hcc", "cch"]); for (let i = 0; i < 8; i++) arm(s, i, i ? 0 : 1); s.players[0].gun = null; expect(viewFor(s, 0).acts!.arm.ok).toBe(true); });
  it("没能做的行动才能跳过", () => { const s = table(FIVE); expect(() => go(s, 0, { type: "REST" })).toThrow("能做的行动"); });
});


describe("经典限枪（只改变枪池）", () => {
  it.each([4, 5, 6, 7, 8])("%i 人：默认8把、经典按人数，拿完后拒绝、归还再拿", n => {
    const s = table([...FIVE, "chh", "hcc", "cch"].slice(0, n));
    expect(viewFor(s, 0).guns).toBe(8); // 缺新字段的旧存档
    s.opts.classicGuns = true;
    const cap = Math.ceil(n / 2);
    expect(viewFor(s, 0).guns).toBe(cap);
    for (let i = 0; i < cap; i++) {
      expect(s.actor).toBe(i);
      go(s, i, { type: "ACT", a: "arm", at: 1 });
      expect(s.ask?.why).toBe("aim");
      say(s, { seats: [n - 1] });
      expect(viewFor(s, i).guns).toBe(cap - i - 1);
    }
    expect(viewFor(s, cap).acts!.arm).toMatchObject({ ok: false, why: "桌上没有枪了" });
    expect(() => go(s, cap, { type: "ACT", a: "arm", at: 0 })).toThrow("桌上没有枪了");
    // 转移已有枪，不改变枪池总数；放下后可以再次拿。
    use(s, cap, "Taser", { seats: [0] }); say(s, { seats: [n - 1] });
    expect(s.players[0].gun).toBeNull(); expect(s.players[cap].gun).not.toBeNull();
    expect(viewFor(s, cap).guns).toBe(0);
    use(s, 0, "K9Unit", { seats: [cap] });
    expect(viewFor(s, cap).guns).toBe(1);
    expect(viewFor(s, cap).acts!.arm.ok).toBe(true);
    go(s, cap, { type: "ACT", a: "arm", at: 0 }); say(s, { seats: [n - 1] });
    expect(viewFor(s, cap).guns).toBe(0);
  });
  it("潜伏战线：限枪拿完后，放贷人仍能用装备换现有枪，但不能凭空多拿", () => {
    const s = table(FIVE.slice(0, 4), "undercover"); s.opts.classicGuns = true;
    arm(s, 1, 2); arm(s, 2, 0); s.players[0].cover = { id: "LoanShark", at: 2 }; s.players[0].hand = ["Coffee"];
    expect(viewFor(s, 0).guns).toBe(0); expect(viewFor(s, 0).acts!.arm.ok).toBe(true);
    go(s, 0, { type: "ACT", a: "arm", at: 1 });
    expect(s.ask).toMatchObject({ why: "loan", seats: [1, 2] }); expect(s.ask?.skip).toBeUndefined();
    say(s, { seats: [1] }); say(s, { seats: [3] });
    expect(s.players[0].gun).not.toBeNull(); expect(s.players[1].gun).toBeNull();
    expect(viewFor(s, 0).guns).toBe(0);
  });
});

describe("开枪和胜负", () => {
  it("打中普通人：翻开全部，出局，枪放回桌上", () => { const s = table(FIVE); arm(s, 0, 2); s.players[2].hand = ["Coffee"]; arm(s, 2, 1); shoot(s); expect(s.step).toBe("react"); expect(waiting(s)).toEqual([2]); go(s, 2, { type: "PASS" }); expect(s.players[2]).toMatchObject({ out: true, gun: null, hand: [] }); expect(s.players[2].cards.every(c => c.up)).toBe(true); expect(s.players[0].gun).toBeNull(); expect(s.actor).toBe(1); });
  it("打中首领：先受伤并摸一张装备，再中一枪才结束", () => {
    const s = table(FIVE); arm(s, 0, 1); shoot(s); expect(s.players[1].cards[0]).toMatchObject({ up: true, wound: true }); expect(s.players[1]).toMatchObject({ out: false }); expect(s.players[1].hand).toHaveLength(1); s.players[1].hand = [];
    until(s, 2); arm(s, 2, 1); s.players.forEach(p => { p.hand = []; }); go(s, 2, { type: "ACT", a: "shoot" }); expect(s.result).toMatchObject({ side: "honest", why: "leader", fallen: 1, winners: [0, 2, 4] }); expect(s.step).toBe("over");
  });
  it("首领中枪以后仍在场，受伤标记跟着底细走", () => { const s = table(FIVE); s.players[1].cards[0].up = s.players[1].cards[0].wound = true; use(s, 0, "Blackmail", { slots: [[1, 0], [2, 1]] }); expect(s.players[2].cards[1]).toMatchObject({ k: "kingpin", wound: true }); expect(sideOf(s, 2)).toBe("crooked"); expect(sideOf(s, 1)).toBe("crooked"); expect(s.players[1].out).toBe(false); });
  it("两张首领到了一个人手里，他一个人赢", () => { const s = table(FIVE); use(s, 2, "Blackmail", { slots: [[0, 0], [1, 1]] }); expect(s.result).toMatchObject({ winners: [1], why: "both", side: null }); });
  it("阵营按首领，没有首领就比多少", () => { const s = table(FIVE); expect(FIVE.map((_, i) => sideOf(s, i))).toEqual(["honest", "crooked", "honest", "crooked", "honest"]); });
  it("瞄准的人出局了就不能开枪", () => { const s = table(FIVE); arm(s, 0, 2); s.players[2].out = true; expect(() => shoot(s)).toThrow("已经出局"); });
  it("出局的人回合跳过", () => { const s = table(FIVE); s.players[1].out = true; go(s, 0, { type: "ACT", a: "inv", seat: 2, at: 0 }); expect(s.actor).toBe(2); });
});

describe("基础装备", () => {
  it("咖啡：这回合完马上轮到用的人", () => { const s = table(FIVE); use(s, 3, "Coffee"); go(s, 0, { type: "ACT", a: "inv", seat: 1, at: 0 }); expect(s.actor).toBe(3); go(s, 3, { type: "ACT", a: "inv", seat: 1, at: 0 }); expect(s.actor).toBe(4); });
  it("除颤器：回到场上，不能救自己", () => { const s = table(FIVE); s.players[2].out = true; use(s, 3, "Defibrillator", { seats: [2] }); expect(s.players[2].out).toBe(false); });
  it("伪装：再也查不了这个人", () => { const s = table(FIVE); use(s, 1, "Disguise", { seats: [1] }); expect(() => go(s, 0, { type: "ACT", a: "inv", seat: 1, at: 0 })).toThrow(); expect(s.discard).toEqual([]); });
  it("证物袋：换到另一个人手里，不能给自己", () => { const s = table(FIVE); s.players[2].hand = ["Wiretap"]; use(s, 0, "EvidenceBag", { seats: [2] }); expect((s.ask as { seats: number[] }).seats).toEqual([1, 3, 4]); say(s, { seats: [4] }); expect(s.players[4].hand).toEqual(["Wiretap"]); });
  it("警犬放下枪；急救包拿掉伤", () => { const s = table(FIVE); arm(s, 2, 0); use(s, 0, "K9Unit", { seats: [2] }); expect(s.players[2].gun).toBeNull(); s.players[1].cards[0].up = s.players[1].cards[0].wound = true; use(s, 3, "MedKit", { slots: [[1, 0]] }); expect(s.players[1].cards[0].wound).toBeUndefined(); });
  it("安检门：挨个查拿枪的人", () => { const s = table(FIVE); arm(s, 1, 0); arm(s, 3, 0); use(s, 0, "MetalDetector"); expect(s.ask).toMatchObject({ why: "inv", about: 1 }); say(s, { slots: [[1, 0]] }); expect(s.ask).toMatchObject({ about: 3 }); say(s, { slots: [[3, 2]] }); expect(s.players[0].knows).toHaveLength(2); });
  it("栽赃：忠诚变节对调，首领不受影响", () => { const s = table(FIVE); use(s, 1, "PlantedEvidence", { seats: [2] }); expect(sideOf(s, 2)).toBe("crooked"); expect(viewFor(s, 2).players[2].cards[0]).toMatchObject({ k: "honest", as: "crooked" }); use(s, 1, "PlantedEvidence", { seats: [0] }); expect(sideOf(s, 0)).toBe("honest"); });
  it("测谎仪：互相看遍", () => { const s = table(FIVE); use(s, 0, "Polygraph", { seats: [1] }); expect(s.ask).toBeNull(); expect(s.players[0].knows).toHaveLength(3); expect(s.players[1].knows).toHaveLength(3); });
  it("限制令：必须改瞄别人再开枪", () => { const s = table(FIVE); arm(s, 0, 2); s.players[2].hand = ["RestrainingOrder"]; shoot(s); go(s, 2, { type: "USE", card: "RestrainingOrder" }); expect(s.ask).toMatchObject({ seat: 0, why: "aim", seats: [1, 3, 4] }); say(s, { seats: [3] }); expect(s.players[2].out).toBe(false); expect(s.players[3].out).toBe(true); expect(s.actor).toBe(1); });
  it("防暴盾：中枪的人挑左右一个挨枪，可以是开枪的人", () => { const s = table(FIVE); arm(s, 1, 0); s.actor = s.doer = 1; s.players[4].hand = ["RiotShield"]; go(s, 1, { type: "ACT", a: "shoot" }); go(s, 4, { type: "USE", card: "RiotShield" }); expect(s.ask).toMatchObject({ seat: 0, why: "shield", seats: [4, 1] }); say(s, { seats: [1] }); expect(s.players[1].cards[0].wound).toBe(true); expect(s.players[0].cards[0].wound).toBeUndefined(); });
  it("烟雾弹：方向反过来", () => { const s = table(FIVE); use(s, 0, "SmokeGrenade"); go(s, 0, { type: "ACT", a: "inv", seat: 1, at: 0 }); expect(s.actor).toBe(4); });
  it("监控：谁查我我查谁，不会没完没了", () => { const s = table(FIVE); use(s, 1, "SurveillanceCamera"); s.players[0].table.push("SurveillanceCamera"); go(s, 0, { type: "ACT", a: "inv", seat: 1, at: 0 }); expect(s.ask).toMatchObject({ seat: 1, why: "inv", about: 0 }); say(s, { slots: [[0, 1]] }); expect(s.players[1].knows).toHaveLength(1); expect(s.actor).toBe(1); });
  it("电击枪：只能自己回合用，抢来这回合不能开", () => { const s = table(FIVE); arm(s, 2, 0); s.players[1].hand = ["Taser"]; expect(() => go(s, 1, { type: "USE", card: "Taser", first: { seats: [2] } })).toThrow("自己的回合"); use(s, 0, "Taser", { seats: [2] }); say(s, { seats: [2] }); expect(s.players[2].gun).toBeNull(); expect(() => shoot(s)).toThrow("这回合不能开"); });
  it("吐真剂翻开任意一张；对讲机全体改瞄；监听车查两个人", () => { const s = table(FIVE); use(s, 0, "TruthSerum", { slots: [[1, 0]] }); expect(s.players[1].cards[0].up).toBe(true); arm(s, 2, 0); arm(s, 3, 0); use(s, 0, "WalkieTalkie", { seats: [3] }); expect([s.players[2].gun!.aim, s.players[3].gun!.aim]).toEqual([3, 3]); s.players[0].hand = ["Wiretap"]; expect(() => go(s, 0, { type: "USE", card: "Wiretap", first: { slots: [[2, 0], [2, 1]] } })).toThrow(); go(s, 0, { type: "USE", card: "Wiretap", first: { slots: [[2, 0], [3, 1]] } }); expect(s.players[0].knows).toHaveLength(2); });
  it("宣布行动后，手里有装备的人都要表态；做不成就重来", () => { const s = table(FIVE); s.players[1].hand = ["Disguise"]; s.players[3].hand = ["Coffee"]; go(s, 0, { type: "ACT", a: "inv", seat: 1, at: 0 }); expect(waiting(s)).toEqual([1, 3]); go(s, 1, { type: "USE", card: "Disguise", first: { seats: [1] } }); expect(s.step).toBe("act"); expect(s.actor).toBe(0); expect(s.players[0].knows).toHaveLength(0); });
  it("行动被装备打乱但还做得成时，可以换一个", () => { const s = table(FIVE); s.players[1].hand = ["TruthSerum"]; s.players[3].hand = ["Coffee"]; go(s, 0, { type: "ACT", a: "inv", seat: 1, at: 0 }); expect(() => go(s, 0, { type: "CHANGE" })).toThrow(); go(s, 1, { type: "USE", card: "TruthSerum", first: { slots: [[0, 1]] } }); go(s, 0, { type: "CHANGE" }); expect(s.step).toBe("act"); go(s, 0, { type: "ACT", a: "inv", seat: 2, at: 0 }); expect(s.step).toBe("react"); });
  it("手里没有装备的人不拖时间，行动直接生效", () => { const s = table(FIVE); go(s, 0, { type: "ACT", a: "inv", seat: 1, at: 0 }); expect(s.actor).toBe(1); });
});

describe("潜伏战线", () => {
  const cover = (s: State, i: number, id: CoverId, at = 2) => { s.players[i].cover = { id, at }; };
  it("被卧底盖住的底细不能查；翻开后要挪走，全翻开就暴露", () => { const s = table(FIVE, "undercover"); cover(s, 1, "Spy", 0); expect(() => go(s, 0, { type: "ACT", a: "inv", seat: 1, at: 0 })).toThrow(); go(s, 0, { type: "ACT", a: "inv", seat: 1, at: 1 }); expect(s.players[1].cover!.at).toBe(1); use(s, 2, "TruthSerum", { slots: [[1, 1]] }); expect(s.ask).toMatchObject({ seat: 1, why: "cover" }); say(s, { slots: [[1, 0]] }); s.players[1].cards[2].up = true; use(s, 2, "TruthSerum", { slots: [[1, 0]] }); expect(s.players[1].cover).toBeNull(); });
  it("军火贩子、审讯官、线人、身份窃贼都接在调查后面", () => {
    let s = table(FIVE, "undercover"); cover(s, 0, "ArmsDealer"); go(s, 0, { type: "ACT", a: "inv", seat: 2, at: 0 }); say(s, { pick: "yes" }); expect(s.ask).toMatchObject({ seat: 2, why: "offer" }); say(s, { pick: "yes" }); expect(s.ask).toMatchObject({ seat: 2, why: "show" }); say(s, { slots: [[2, 0]] }); say(s, { seats: [0] }); expect(s.players[2].gun!.aim).toBe(0);
    s = table(FIVE, "undercover"); cover(s, 0, "Interrogator"); go(s, 0, { type: "ACT", a: "inv", seat: 2, at: 0 }); say(s, { slots: [[2, 1]] }); expect(s.players[0].knows).toHaveLength(2); expect(s.actor).toBe(1);
    s = table(FIVE, "undercover"); cover(s, 0, "Informant"); go(s, 0, { type: "ACT", a: "inv", seat: 1, at: 0 }); say(s, { seats: [3, 4] }); expect(viewFor(s, 4).players[1].cards[0].k).toBe("kingpin"); expect(viewFor(s, 2).players[1].cards[0].k).toBeNull();
    s = table(FIVE, "undercover"); cover(s, 0, "IdentityThief"); go(s, 0, { type: "ACT", a: "inv", seat: 2, at: 0 }); say(s, { slots: [[0, 0]] }); expect(sideOf(s, 2)).toBe("honest"); expect(s.players[2].cards[0].k).toBe("agent"); expect(s.players[0].cards[0].k).toBe("honest");
  });
  it("保镖让别人摸、扒手抽别人的、放贷人换枪、走私客不翻牌", () => {
    let s = table(FIVE, "undercover"); cover(s, 0, "Bodyguard"); go(s, 0, { type: "ACT", a: "equip", at: 1 }); say(s, { seats: [3] }); expect(s.players[3].hand).toHaveLength(1); expect(s.players[0].cards[1].up).toBe(true);
    s = table(FIVE, "undercover"); cover(s, 0, "Looter"); s.players[2].hand = ["MedKit"]; go(s, 0, { type: "ACT", a: "equip", at: 1 }); go(s, 2, { type: "PASS" }); say(s, { seats: [2] }); expect(s.players[0].hand).toEqual(["MedKit"]);
    s = table(FIVE, "undercover"); cover(s, 0, "LoanShark"); s.players[0].hand = ["Coffee"]; arm(s, 1, 0); go(s, 0, { type: "ACT", a: "arm", at: 1 }); say(s, { seats: [1] }); say(s, { seats: [1] }); expect(s.players[1]).toMatchObject({ gun: null, hand: ["Coffee"] }); expect(s.players[0].gun!.aim).toBe(1);
    s = table(FIVE, "undercover"); cover(s, 0, "Smuggler"); go(s, 0, { type: "ACT", a: "arm" }); expect(s.players[0].cards.every(c => !c.up)).toBe(true);
  });
  it("老千、内鬼、狙击手、送货员只能在行动前用一次", () => {
    let s = table(FIVE, "undercover"); cover(s, 0, "Hustler"); s.players[1].knows = [0]; go(s, 0, { type: "SKILL", id: "Hustler" }); expect(s.players[1].knows).toEqual([]); expect(() => go(s, 0, { type: "SKILL", id: "Hustler" })).toThrow();
    s = table(FIVE, "undercover"); cover(s, 0, "Mole"); s.players[0].cards[0].up = true; go(s, 0, { type: "SKILL", id: "Mole", first: { slots: [[0, 0]] } }); expect(s.players[0].cards[0].up).toBe(false); expect(viewFor(s, 3).players[0].cards[0].seen).toBe(true); s.players[0].cards[0].up = s.players[0].cards[0].wound = true; s.used = []; expect(viewFor(s, 0).skill!.c.ok).toBe(false);
    s = table(FIVE, "undercover"); cover(s, 0, "Sniper"); arm(s, 0, 1); go(s, 0, { type: "SKILL", id: "Sniper", first: { seats: [2] } }); shoot(s); expect(s.players[2].out).toBe(true);
    s = table(FIVE, "undercover"); cover(s, 0, "Transporter"); cover(s, 1, "Spy", 0); go(s, 0, { type: "SKILL", id: "Transporter", first: { slots: [[1, 2]] } }); expect(s.players[1].cover!.at).toBe(2); go(s, 0, { type: "ACT", a: "inv", seat: 1, at: 0 }); expect(s.ask).toMatchObject({ why: "cart", seat: 0 }); say(s, null); expect(s.actor).toBe(1);
  });
  it("间谍改瞄准时查新目标，渗透者看装备", () => { let s = table(FIVE, "undercover"); cover(s, 0, "Spy"); arm(s, 0, 1); go(s, 0, { type: "ACT", a: "inv", seat: 2, at: 0 }); go(s, 0, { type: "AIM", seat: 3 }); expect(s.ask).toMatchObject({ why: "spy", about: 3 }); say(s, { slots: [[3, 0]] }); expect(s.players[0].knows).toHaveLength(2); s = table(FIVE, "undercover"); cover(s, 0, "Infiltrator"); s.players[2].hand = ["MedKit"]; go(s, 0, { type: "ACT", a: "inv", seat: 2, at: 0 }); go(s, 2, { type: "PASS" }); expect(viewFor(s, 0).events.find(e => e.t === "hand")).toMatchObject({ cards: ["MedKit"] }); expect(JSON.stringify(viewFor(s, 1).events)).not.toContain("MedKit"); });
  it("防弹头盔：这一枪不算，枪放回去，开枪的人全翻开", () => { const s = table(FIVE, "undercover"); arm(s, 0, 1); s.players[4].hand = ["Helmet"]; shoot(s); go(s, 4, { type: "USE", card: "Helmet" }); expect(s.players[1].cards[0].wound).toBeUndefined(); expect(s.players[0].gun).toBeNull(); expect(s.players[0].cards.every(c => c.up)).toBe(true); expect(s.actor).toBe(1); });
  it("检查手套只给看没盖住的；安检棒看装备再盖回一张", () => { let s = table(FIVE, "undercover"); cover(s, 1, "Spy", 0); use(s, 0, "InspectionGloves", { seats: [1] }); expect(viewFor(s, 4).players[1].cards.map(c => c.k)).toEqual([null, "crooked", "crooked"]); s = table(FIVE, "undercover"); s.players[0].cards[0].up = true; s.players[1].hand = ["Coffee"]; use(s, 0, "SecurityWand", { slots: [[1, 0]] }); say(s, { slots: [[0, 0]] }); expect(s.players[0].cards[0].up).toBe(false); });
});

describe("晋升", () => {
  const act = (s: State, promo: PromoId, first?: Answer) => { s.players[0].promos = [promo]; return go(s, 0, { type: "ACT", a: "promo", promo, ...(first ? { first } : {}) }); }, T = () => table(FIVE, "promoted");
  it("外交官、法医、勘查员、活靶子", () => {
    let s = T(); act(s, "Ambassador"); expect(s.ask).toMatchObject({ why: "ambassador", card: "K9Unit", seat: 0 }); expect(JSON.stringify(viewFor(s, 1))).not.toContain("K9Unit"); say(s, { seats: [2] }); expect(s.players[2].hand).toEqual(["K9Unit"]);
    s = T(); s.players[1].out = true; s.players[1].cards.forEach(c => { c.up = true; }); act(s, "Coroner", { slots: [[1, 1]] }); expect((s.ask as { slots: unknown[] }).slots).toEqual([[0, 1], [0, 2]]); say(s, { slots: [[0, 1]] }); expect(s.players[0].cards[1].k).toBe("crooked");
    s = T(); s.players[1].hand = ["MedKit"]; act(s, "CrimeSceneAnalyst", { seats: [1] }); go(s, 1, { type: "PASS" }); say(s, { seats: [3] }); expect(s.players[3].hand).toEqual(["MedKit"]);
    s = T(); arm(s, 1, 2); arm(s, 3, 2); act(s, "Decoy"); expect([s.players[1].gun!.aim, s.players[3].gun!.aim]).toEqual([0, 0]);
  });
  it("副警长让别人的枪响，警长开完枪交枪，神枪手先改瞄", () => {
    let s = T(); arm(s, 1, 2); s.players[0].hand = ["Coffee"]; act(s, "Deputy", { seats: [1] }); expect(s.players[2].out).toBe(true); expect(s.players[1].gun).toBeNull(); expect(s.discard).toContain("Coffee");
    s = T(); arm(s, 0, 2); act(s, "Sheriff"); expect(s.ask).toMatchObject({ why: "handover", seats: [1, 3, 4] }); say(s, { seats: [4] }); say(s, { seats: [1] }); expect(s.players[4].gun!.aim).toBe(1); expect(s.players[0].gun).toBeNull();
    s = T(); arm(s, 0, 2); act(s, "Sharpshooter", { seats: [3] }); expect(s.players[3].out).toBe(true); expect(s.players[2].out).toBe(false);
  });
  it("调度员让别人替一次；做完还是回到自己", () => { const s = T(); act(s, "Dispatcher", { seats: [3] }); expect(waiting(s)).toEqual([3]); expect(viewFor(s, 0).acts).toBeNull(); go(s, 3, { type: "ACT", a: "inv", seat: 0, at: 0 }); expect(s.players[3].knows).toHaveLength(1); expect(s.actor).toBe(1); });
  it("证物管理员多摸一张；特警能留两张", () => { const s = T(); act(s, "EvidenceManager"); say(s, { slots: [[0, 1]] }); expect(s.players[0].hand).toHaveLength(2); expect(s.ask).toMatchObject({ why: "limit" }); const t = T(); t.players[0].promos = ["SwatOfficer"]; t.players[0].hand = ["MedKit"]; go(t, 0, { type: "ACT", a: "equip", at: 1 }); expect(t.players[0].hand).toHaveLength(2); expect(handLimit(t.players[0])).toBe(2); });
  it("督察、化验员、翻译", () => { let s = T(); act(s, "Inspector", { slots: [[1, 0], [2, 0]] }); expect(s.players[0].knows).toHaveLength(2); s = T(); act(s, "LabTechnician", { slots: [[1, 0]] }); say(s, { slots: [[1, 1]] }); expect(s.players[0].knows).toHaveLength(2); s = T(); act(s, "Translator", { slots: [[1, 0]] }); expect(s.ask).toMatchObject({ why: "share", max: 2 }); say(s, { seats: [2, 3] }); expect(s.players[3].knows).toHaveLength(1); });
  it("教官、谈判专家、文书、和事佬", () => {
    let s = T(); act(s, "Instructor", { seats: [2] }); say(s, { slots: [[2, 2]] }); say(s, { seats: [0] }); expect(s.players[2].gun!.aim).toBe(0);
    s = T(); arm(s, 1, 0); s.players[0].hand = ["Coffee"]; act(s, "Negotiator", { seats: [1] }); say(s, { seats: [2] }); expect(s.players[0].gun!.aim).toBe(2); expect(s.players[1].hand).toEqual(["Coffee"]);
    s = T(); arm(s, 0, 1); s.players[0].hand = ["Coffee"]; act(s, "PaperPusher", { seats: [2] }); say(s, { pick: "both" }); expect(s.players[2].hand).toEqual(["Coffee"]); say(s, { seats: [1] }); expect(s.players[2].gun!.aim).toBe(1); expect(s.players[0].gun).toBeNull();
    s = T(); arm(s, 0, 1); arm(s, 1, 0); act(s, "PeaceOfficer", { seats: [1] }); expect(s.players[0].gun ?? s.players[1].gun).toBeNull();
  });
  it("急救员、检察官、心理医生、招募官、典狱长", () => {
    let s = T(); s.players[2].out = true; act(s, "Paramedic", { seats: [2] }); expect(s.players[2].out).toBe(false); s = T(); act(s, "Prosecutor", { slots: [[1, 0]] }); expect(s.players[1].cards[0].up).toBe(true);
    s = T(); arm(s, 1, 0); act(s, "Psychologist", { seats: [1] }); say(s, { seats: [3] }); expect(s.players[1].gun!.aim).toBe(3); s = T(); s.players[2].cards[0].up = s.players[3].cards[0].up = true; s.players[0].hand = ["Coffee"]; act(s, "Recruiter", { slots: [[2, 0], [3, 0]] }); expect(s.players[2].cards[0].k).toBe("crooked"); expect(s.players[0].hand).toEqual([]); s = T(); s.players[2].hand = ["Coffee"]; act(s, "Warden", { seats: [2] }); go(s, 2, { type: "PASS" }); expect(s.players[2].hand).toEqual([]);
  });
  it("爆裂弹带上旁边的人，带枪盾牌反弹，穿甲弹再补一枪", () => {
    let s = T(); arm(s, 0, 2); s.players[0].hand = ["ExplodingRounds"]; shoot(s); go(s, 0, { type: "USE", card: "ExplodingRounds" }); say(s, { seats: [3] }); expect([s.players[2].out, s.players[3].out]).toEqual([true, true]);
    s = T(); arm(s, 0, 2); s.players[2].hand = ["Gunshield"]; shoot(s); go(s, 2, { type: "USE", card: "Gunshield" }); expect(s.players[2].out).toBe(true); expect(s.players[0].cards[0].wound).toBe(true);
    s = T(); arm(s, 0, 1); s.players[0].hand = ["PenetratingRounds"]; shoot(s); expect(waiting(s)).toEqual([0]); go(s, 0, { type: "PASS" }); if (s.ask?.why !== "pierce") throw Error("应该问要不要穿甲"); expect(viewFor(s, 3).asking).toEqual({ seat: 0, why: "think" }); say(s, { seats: [1] }); expect(s.result?.side).toBe("honest");
  });
  it("警棍、装备包、做手脚、风衣、单向镜", () => {
    const s = T(); arm(s, 1, 0); use(s, 0, "Baton", { seats: [1] }); say(s, { seats: [1] }); expect(s.players[1].gun!.aim).toBe(1); use(s, 0, "DuffelBag", { seats: [2, 3] }); expect(s.players[2].hand).toHaveLength(1); use(s, 0, "TaintedEvidence", { slots: [[2, 0]] }); expect(sideOf(s, 2)).toBe("crooked"); s.players[2].table.push("PlantedEvidence"); expect(viewFor(s, 2).players[2].cards[0].as).toBeUndefined();
    s.players[4].cards.forEach(c => { c.up = true; }); use(s, 0, "Trenchcoats", { seats: [4] }); expect(s.players[4].cards.every(c => !c.up)).toBe(true); use(s, 0, "TwoWayMirror", { slots: [[1, 0]] }); say(s, { seats: [2] }); expect(viewFor(s, 2).players[1].cards[0].k).toBe("kingpin");
  });
  it("赢家得勋章，首领再颁一枚，两枚换一张晋升，图纸另算", () => {
    const s = T(); s.players[1].cards[0].up = s.players[1].cards[0].wound = true; s.players[3].hand = ["SecretPlans"]; arm(s, 0, 1); shoot(s); go(s, 3, { type: "PASS" }); expect(s.step).toBe("award"); expect(s.ask).toMatchObject({ why: "honor", seat: 0 }); say(s, { seats: [2] }); expect(s.step).toBe("over");
    // 开局各 1 枚；0、2、4 赢 +1；3 有图纸 +1；2 再得一枚
    expect(s.players.map(p => [p.medals, p.promos.length])).toEqual([[0, 1], [1, 0], [1, 1], [0, 1], [0, 1]]);
  });
  it("第三张晋升可以换掉一张旧的", () => { const s = T(); s.players[0].promos = ["Decoy", "Warden"]; s.players[1].cards[0].up = s.players[1].cards[0].wound = true; arm(s, 0, 1); shoot(s); say(s, { seats: [4] }); expect(s.ask).toMatchObject({ why: "third", seat: 0 }); say(s, { pick: "Decoy" }); expect(s.players[0].promos).toHaveLength(2); expect(s.players[0].promos).not.toContain("Decoy"); });
});

describe("僵尸", () => {
  const Z = () => table(FIVE, "zombies"), turn = (s: State, i: number, aim = i) => { s.players[i].arms = aim; s.players[i].cards.forEach(c => { c.up = true; }); };
  it("普通人中枪变僵尸，手先指着自己，不能拿枪和调查", () => { const s = Z(); arm(s, 0, 2); shoot(s); expect(s.players[2]).toMatchObject({ out: false, arms: 2 }); expect(sideOf(s, 2)).toBe("zombie"); until(s, 2); const a = viewFor(s, 2).acts!; expect([a.inv.ok, a.arm.ok, a.shoot.ok, a.bite.ok, a.equip.ok]).toEqual([false, false, false, false, true]); });
  it("咬人：普通人也变僵尸，咬完要换目标；咬死受伤的首领，僵尸赢", () => {
    const s = Z(); turn(s, 0, 2); s.players[0].cards[0].k = "honest"; go(s, 0, { type: "ACT", a: "bite" }); expect(s.players[2].arms).toBe(2); expect(s.step).toBe("aim"); expect(() => go(s, 0, { type: "AIM", seat: 2 })).toThrow("换一个目标"); go(s, 0, { type: "AIM", seat: 1 });
    s.players[1].cards[0].up = s.players[1].cards[0].wound = true; s.actor = s.doer = 0; s.step = "act"; s.used = []; go(s, 0, { type: "ACT", a: "bite" }); expect(s.result).toMatchObject({ side: "zombie", winners: [0, 2], why: "bite" });
  });
  it("对着僵尸开枪：他的手转回去，枪还在手里", () => { const s = Z(); turn(s, 2, 0); arm(s, 0, 2); shoot(s); expect(s.players[2].arms).toBe(2); expect(s.players[0].gun).not.toBeNull(); });
  it("喷火器、弩、砍刀", () => { let s = Z(); turn(s, 2, 0); use(s, 1, "Flamethrower"); expect(s.players[2].arms).toBe(2); s = Z(); arm(s, 2, 1); use(s, 1, "Crossbow", { seats: [2] }); expect(s.players[2].arms).toBe(2); s = Z(); arm(s, 3, 1); use(s, 1, "Machete", { seats: [3] }); expect(s.players[3].arms).toBe(3); });
  it("电锯：是首领就挑人中枪，不是就自己中枪", () => { let s = Z(); use(s, 2, "Chainsaw", { slots: [[1, 0]] }); expect(s.ask).toMatchObject({ seat: 2, why: "saw" }); say(s, { seats: [3] }); expect(s.players[3].arms).toBe(3); s = Z(); use(s, 2, "Chainsaw", { slots: [[1, 1]] }); expect(s.players[2].arms).toBe(2); });
  it("输血管对换两张首领，伤跟着走", () => { const s = Z(); s.players[0].cards[0].up = s.players[1].cards[0].up = true; s.players[1].cards[0].wound = true; use(s, 2, "TransfusionTube"); expect(s.players[0].cards[0]).toMatchObject({ k: "kingpin", wound: true }); expect(s.players[1].cards[0].k).toBe("agent"); });
  it("武器箱、僵尸面具、僵尸血清", () => {
    let s = Z(); s.players[2].cards.forEach(c => { c.up = true; }); use(s, 0, "WeaponsCrate"); expect(s.ask).toMatchObject({ seat: 2, why: "crateGun" }); say(s, { seats: [1] }); expect(s.players[2].gun).toMatchObject({ aim: 1 }); expect(viewFor(s, 2).players[2].cold).toBe(true);
    s = Z(); turn(s, 2, 0); use(s, 0, "ZombieMask", { seats: [2] }); say(s, { seats: [1] }); expect(s.players[2].arms).toBeNull(); expect(s.players[2].cards.map(c => c.k)).toContain("kingpin"); expect(sideOf(s, 1)).toBe("honest");
    s = Z(); use(s, 2, "ZombieSerum"); expect(s.players[2].arms).toBe(2); say(s, { pick: "kingpin" }); expect(s.players[1].cards[0].up).toBe(true);
  });
});

describe("不漏底、不卡死", () => {
  it("每种装备和晋升都有做法和说明", () => { expect(EQUIP_IDS.filter(id => !GEAR[id])).toEqual(["PenetratingRounds", "SecretPlans"]); expect(PROMO_IDS.filter(id => !PROMO[id])).toEqual(["SwatOfficer"]); expect(COVER_IDS).toHaveLength(14); expect(EQUIP_IDS.every(id => EQUIPS[id].text.length > 6)).toBe(true); });
  it("请求乱来也不会改坏局面", () => { const s = table(FIVE); for (const m of [null, 3, {}, { type: "ACT" }, { type: "ACT", a: "x" }, { type: "ACT", a: "inv" }, { type: "ACT", a: "inv", seat: "1", at: 0 }, { type: "ACT", a: "promo", promo: "Sheriff" }, { type: "USE", card: "Coffee" }, { type: "ANSWER", id: 1, answer: {} }, { type: "AIM", seat: 9 }, { type: "SAY", seat: 9, at: 0, k: "honest" }, { type: "SAY", seat: 1, at: 7, k: "honest" }, { type: "ARRANGE", order: [0, 0, 1] }, { type: "COVER", at: 1 }, { type: "SKILL", id: "Mole" }]) expect(() => go(s, 0, m as Move)).toThrow(); });
  for (const module of MODULE_IDS) for (const classicGuns of [false, true]) it(`${module}${classicGuns ? "经典限枪" : "第四版"}：随便打、电脑打都能打完，牌不多不少，别人的视角里没有秘密`, () => {
    for (let g = 0; g < 24; g++) {
      const rnd = rng(g * 991 + module.length), n = 4 + g % 5, s = setup(n, { module, smuggler: g % 2 === 0, firstPromo: g % 3 === 0, classicGuns }, rnd, rnd(n)), total = deckOf(module).length; let k = 0;
      while (s.step !== "over") {
        const w = waiting(s); expect(w.length).toBeGreaterThan(0); const i = w[rnd(w.length)], v = viewFor(s, i), l = g % 2 ? moves(v, rnd) : [botMove(v, rnd)!]; apply(s, i, l[rnd(l.length)], rnd); const q = g % 2 ? null : botSay(viewFor(s, i), rnd); if (q) apply(s, i, q, rnd); expect(beatMs(s.events)).toBeGreaterThanOrEqual(0); expect(s.players.filter(p => p.gun).length).toBeLessThanOrEqual(classicGuns ? Math.ceil(n / 2) : 8);
        expect(new Set(s.players.flatMap(p => p.cards.map(c => c.id))).size).toBe(n * 3); expect(s.deck.length + s.discard.length + s.players.reduce((a, p) => a + p.hand.length + p.table.length, 0) + s.players.reduce((a, p) => a + p.cards.filter(c => c.taint).length, 0) + (s.ask?.card ? 1 : 0)).toBeLessThanOrEqual(total);
        expect(s.players.every(p => !(p.gun && p.arms !== null) && (s.ask || s.step === "over" || s.step === "award" || p.out || p.hand.length <= handLimit(p)))).toBe(true); if (s.action && (s.action.k === "shoot" || s.action.k === "bite")) expect(targetsOf(s, s.action).length).toBeGreaterThan(0);
        if (!s.result) { const me = rnd(n), z = viewFor(s, me); z.players.forEach((p, j) => { if (j === me) return; expect(p.hand).toBeNull(); expect(p.side).toBeNull(); p.cards.forEach((c, at) => { if (!c.up && !s.players[me].knows.includes(s.players[j].cards[at].id)) expect(c.k).toBeNull(); }); }); expect(z.events.some(e => "only" in e || "x" in e)).toBe(false); if (s.ask && s.ask.seat !== me) expect(z.ask).toBeNull(); }
        if (++k > 5000) throw Error("打不完");
      }
    }
  });
});
