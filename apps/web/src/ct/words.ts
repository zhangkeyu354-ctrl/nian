import { WONDER, type MapId } from "../../../../packages/catan/src/sea.ts";
import { LAND, RES, type Res } from "../../../../packages/catan/src/board.ts";
import type { Prog } from "../../../../packages/catan/src/knights.ts";
import type { Dev, News, View } from "../../../../packages/catan/src/engine.ts";
export const short = (n: string) => n.replace(/^电脑·/, "");
export const DEV: Record<Dev, { name: string; text: string; use: string }> = {
  knight: { name: "骑士", text: "把强盗赶到别的地上，再从旁边的一家偷一张资源。最先出满 3 个骑士的人得 2 分。", use: "派出骑士" },
  roads: { name: "修路队", text: "免费铺 2 段路。", use: "免费铺路" },
  plenty: { name: "丰收年", text: "从银行任意拿 2 张资源。", use: "拿这两张" },
  mono: { name: "垄断", text: "说一种资源，所有人手里的这种都归你。", use: "全部收走" },
  vp: { name: "名胜", text: "直接算 1 分，别人看不到。凑够分数时自动亮出来。", use: "" },
};
/** 城市与骑士的牌名、三条发展线。中文名等授权版核对，见 docs/catan/规则核对表.md */
export const PROGS: Record<Prog, string> = { alchemy: "炼金术", crane: "起重机", engineer: "工程学", invent: "发明", irrigate: "灌溉", medicine: "医药", mining: "采矿", roads: "筑路", smith: "锻造", print: "印刷术", harbor: "商业港口", guild: "行会会费", merchant: "商人", fleet: "商船队", resmono: "资源垄断", trademono: "贸易垄断", charter: "宪法", diplomat: "外交", warlord: "鼓舞士气", spy: "间谍", intrigue: "阴谋", sabotage: "破坏", tax: "税收", treason: "背叛", wedding: "婚礼" };
export const TRACK = ["科学", "贸易", "政治"] as const;
export const STEP = [["学校", "图书馆", "引水渠", "剧院", "大学"], ["市场", "贸易所", "商人行会", "银行", "大交易所"], ["市政厅", "大使馆", "要塞", "法院", "最高议会"]] as const;
export const RANK = ["", "普通骑士", "强壮骑士", "无敌骑士"] as const;
/** 每张进步牌的用法，照规则书用自己的话写。use 是按钮上的字，没有就是翻开直接算分 */
export const PLAY: Record<Prog, { text: string; use: string }> = {
  alchemy: { text: "掷骰子之前用。两颗数字骰的点数由你来定，事件骰照常掷。", use: "按这个点数掷" }, crane: { text: "这回合升一次城市发展，少付 1 张商品。", use: "升这一条" }, engineer: { text: "免费给自己的一座城市筑一道城墙。", use: "筑在这里" }, invent: { text: "把两块地上的数字对调。2、6、8、12 不能动。", use: "对调这两块" },
  irrigate: { text: "你的房子挨着几块麦田，每块给你 2 张小麦。", use: "收小麦" }, medicine: { text: "这次升城市只要 2 张矿石和 1 张小麦。", use: "升这座" }, mining: { text: "你的房子挨着几座矿山，每座给你 2 张矿石。", use: "收矿石" }, roads: { text: "免费铺 2 段路。玩航海家时也可以造船。", use: "免费铺路" },
  smith: { text: "免费给最多 2 个骑士各升一级。升到无敌骑士仍然要先有要塞。", use: "升级" }, print: { text: "翻开就算 1 分，不会被偷走。", use: "" }, harbor: { text: "这回合可以找每个人各换一次：你给 1 张资源，对方要给你 1 张商品，给哪种由对方挑。对方没有商品就不换。", use: "打开商港" }, guild: { text: "选一个分数比你高的人，看他的手牌，挑 2 张拿走。", use: "看他的手牌" },
  merchant: { text: "把商人放到挨着你房子的一块地上。商人归你的时候，这种资源 2 换 1，还多算 1 分。", use: "放在这里" }, fleet: { text: "选一种资源或商品，这回合用它和银行都是 2 换 1。", use: "就用它" }, resmono: { text: "说一种资源，每个人都要给你 2 张，不够就有几张给几张。", use: "向大家要" }, trademono: { text: "说一种商品，有的人每人给你 1 张。", use: "向大家要" },
  charter: { text: "翻开就算 1 分，不会被偷走。", use: "" }, diplomat: { text: "拿掉任意一段空头的路，也就是有一头什么都没接的路。拿的是自己的，可以马上免费铺到别处。", use: "拿掉这段" }, warlord: { text: "把自己所有的骑士一次叫醒，不用付小麦。", use: "全部叫醒" }, spy: { text: "看一个人手里的进步牌，可以拿走一张。", use: "看他的牌" },
  intrigue: { text: "把站在你路边的一个别家骑士赶走。他能退就退，没地方退就回到主人手边。", use: "赶走他" }, sabotage: { text: "分数和你一样或者比你高的人，都要弃掉一半的资源和商品。", use: "让他们弃牌" }, tax: { text: "把强盗移到新的地上，那块地旁边的每家都被你抽 1 张。蛮族来过一次以后才能用。", use: "把强盗放这里" }, treason: { text: "选一个人，他要拿掉自己的一个骑士。你可以免费放上一个同样强或者弱一些的骑士。", use: "策反他" }, wedding: { text: "分数比你高的人，每人挑 2 张资源或商品送给你。", use: "收贺礼" },
};
/** 候场和开场的一句话 */
export const CKSAY = "城市能一级级发展，骑士要守住从海上来的蛮族";
/** 三条发展线升到第三级得到的本领 */
export const PERK = ["掷骰后什么都没拿到，就从银行任选 1 张资源", "所有商品都能 2 张换 1 张", "可以把骑士升到最强的无敌骑士"] as const;
export const GATE = ["绿", "黄", "蓝"] as const;
export const pack = (a: readonly number[]) => a.flatMap((n, r) => n ? [`${n} ${RES[r]}`] : []).join("、");
/** 每个剧本一句话，再加几条和基础版不一样的地方 */
export const STORY: Record<MapId, { blurb: string; more: string[] }> = {
  base: { blurb: "最经典的一座岛，第一次玩就选它", more: [] },
  SF1: { blurb: "造船出海，登上每座新岛都多得 2 分", more: ["开局只能住在大岛上。", "在每座小岛盖下第一座村庄时，额外得 2 分。"] },
  SF2: { blurb: "四座岛一样大，先占两座，再抢另外两座", more: ["开局两座村庄可以在同一座岛，也可以分开。住着的就是你的家乡。", "在家乡以外的岛盖下第一座村庄时，额外得 2 分。"] },
  SF3: { blurb: "船开到哪，雾就散到哪，揭开的地当场送资源", more: ["船或路的一头碰到迷雾，就把那一格翻开。翻到出产资源的地，当场拿 1 张那种资源；翻到海，什么也没有。"] },
  SF4: { blurb: "翻过沙漠，或者绕海过去，那头是新天地", more: ["开局只能住在沙漠这一边的大岛上。", "在沙漠那头、或者每座小岛盖下第一座村庄时，额外得 2 分。"] },
  SF5: { blurb: "沿着小岛航行，路过就能捡到分数、港口和发展牌", more: ["小岛上住着别的部落，不能盖村庄。村庄和强盗只能放在有数字的地上。", "船放到或者开到有标记的岸边，就拿走标记：奖章算 1 分，牌是一张发展牌，港口可以放到自己的岸边。"] },
  SF6: { blurb: "把航线接到村落，用布匹换分数", more: ["开局每人摆 3 座村庄。小岛不能盖村庄。", "航线接到一座村落就算通商，当场得 1 块布；以后掷出村落的数字，再得 1 块。每 2 块布算 1 分。", "通了商才能指挥海盗。海盗旁边有别人的船，可以偷 1 张资源或 1 块布。", "这一局不算最长的贸易路线。有 5 座村落的布发完时也会结束，分高的赢，同分比布。"] },
  SF7: { blurb: "把船改成战船，打下海盗占着的堡垒", more: ["不用强盗。掷骰时海盗船队先走，步数是两颗骰子里小的那颗，停在谁的房子旁边就打谁。战船比点数多，任选 1 张资源；比点数少，丢 1 张，每座城市再多丢 1 张。", "骑士牌把一条船改成战船。这一局没有最长的贸易路线，也没有骑士最多的奖励。", "远航的线不能分叉，要先经过自己颜色的登陆点，再到自己颜色的堡垒。航线接到堡垒后，每次结束回合自动攻打：战船比骰子多就拿掉一个巢穴，一样多丢 1 条船，更少丢 2 条。", "拿掉 3 个巢穴，堡垒就变成你的村庄。打下堡垒，并且有 10 分才算赢。"] },
  SF8: { blurb: "抢一座奇观来盖，先盖满 4 级就赢", more: ["每座奇观有自己的条件，满足了才能选，一人只能盖一座。之后每付一次材料盖一级，一回合可以盖好几级。", "先盖满 4 级的人赢；或者有 10 分，而且级数比所有人都高。", "有叉的路口开局不能落脚。这一局没有海盗船。登上小岛盖第一座村庄额外得 1 分。"] },
  SF9: { blurb: "海和岛全部随机，港口由大家轮流摆", more: ["开局先轮流把港口放到岸边，港口之间至少隔一条边。", "在开局没住过的岛上盖下第一座村庄时，额外得 1 分。"] },
};
/** 换了剧本，有些牌的用法不一样 */
export const devText = (k: Dev, map: MapId = "base") => k === "knight" && map === "SF7" ? { ...DEV.knight, text: "把离家最近的一条船改成战船。", use: "改成战船" } : k === "knight" && map !== "base" ? { ...DEV.knight, text: map === "SF8" ? DEV.knight.text : "把强盗赶到别的地上，或者把海盗开到别的海上，再从旁边的一家偷一张资源。最先出满 3 个骑士的人得 2 分。" } : k === "roads" && map !== "base" ? { ...DEV.roads, text: "免费铺 2 段路，或者造 2 条船，各来一个也行。", use: "免费铺路造船" } : DEV[k];
/** 一条动静说成一句话 */
export function line(q: News, v: View, who: (i: number) => string): string {
  const w = who(q.by);
  switch (q.k) {
    case "open": return v.phase === "port" ? `${w}先放港口` : v.opts.random || v.sv ? `${w}先摆` : "新手固定图"; case "place": return q.ships ? "每人一座村庄、一条船已经摆好" : "每人两座村庄、两段路已经摆好"; case "turn": return q.pair ? `${w}可以顺便建造` : `轮到${w}`; case "roll": return `${w}掷出 ${q.d[0] + q.d[1]}` + (q.ev === undefined || q.ev === null ? "" : q.ev === "ship" ? "，蛮族船前进一步" : `，${GATE[q.ev]}城门，看红骰 ${q.d[1]}`);
    case "gain": { const by = new Map<number, number[]>(); for (const x of q.list) { const a = by.get(x.p) ?? [0, 0, 0, 0, 0, 0, 0, 0]; a[x.r] += x.n; by.set(x.p, a); } const s = [...by].map(([p, a]) => `${who(p)}得 ${pack(a)}`).join("；"); return (s || "这次没人有收获") + (q.short?.length ? `。${q.short.map(r => RES[r]).join("、")}不够分` : ""); }
    case "road": return `${w}铺了一段路`; case "settle": return `${w}盖了一座${q.city ? "城市" : "村庄"}`; case "city": return `${w}把村庄升成了城市`; case "buy": return q.card ? `你买到「${DEV[q.card].name}」` : `${w}买了一张发展牌`;
    case "dev": return q.card === "plenty" ? `${w}用「丰收年」拿了${q.r!.map(r => RES[r]).join("和")}` : q.card === "mono" ? `${w}用「垄断」收走 ${q.take!.reduce((a, b) => a + b, 0)} 张${RES[q.r![0]]}` : `${w}用了「${DEV[q.card].name}」`;
    case "discard": return `${w}弃掉 ${pack(q.cs)}`; case "robber": return `${w}把强盗放到${LAND[v.board.hexes[q.h].t]}${v.board.hexes[q.h].n || ""}`; case "steal": return `${w}偷了${who(q.to)} 1 张${q.r === undefined ? "资源" : RES[q.r]}`;
    case "bank": return `${w}用 ${pack(q.give)}换到 ${pack(q.get)}`; case "trade": return `${w}拿 ${pack(q.give)}，和${who(q.to)}换到 ${pack(q.get)}`; case "offer": return `${w}想用 ${pack(q.give)}换 ${pack(q.want)}`;
    case "longest": return q.n ? `${w}有了最长的${v.sv ? "贸易路线" : "路"}，${q.n} 段` : `最长的${v.sv ? "贸易路线" : "路"}断了，暂时没人算`; case "army": return `${w}的骑士最多，有 ${q.n} 个`; case "win": return `${w}赢了`;
    case "ship": return `${w}造了一条船`; case "sail": return `${w}把一条船开到了别处`; case "reveal": return `${w}揭开迷雾，是${LAND[q.t]}${q.n || ""}${q.r === undefined ? "" : `，得 1 ${RES[q.r]}`}`; case "pick": return `${w}从金矿挑了 ${pack(q.cs)}`;
    case "pirate": return q.h < 0 ? `${w}把海盗赶回了港外` : `${w}把海盗开到了别处`; case "isle": return `${w}登上新的岛，多得 ${q.n} 分`; case "chip": return `${w}拿到了${q.what === "vp" ? "一枚奖章，算 1 分" : q.what === "dev" ? "一张发展牌" : "一座港口"}`;
    case "port": return `${w}放下了${q.t < 0 ? "3 换 1" : RES[q.t as Res] + " 2 换 1"}的港口`; case "cloth": { const by = new Map<number, number>(); for (const x of q.list) by.set(x.p, (by.get(x.p) ?? 0) + x.n); return [...by].map(([p, n]) => n ? `${who(p)}${q.tie ? "和村落通商，" : ""}得 ${n} 块布` : `${who(p)}和村落通商，布已经发完了`).join("；"); }
    case "lift": return `${w}偷了${who(q.to)} 1 块布`; case "war": return `${w}有了一条战船`; case "wonder": return `${w}开始盖${WONDER[q.w].name}`; case "level": return `${w}把${WONDER[q.w].name}盖到了第 ${q.n} 级`;
    case "fleet": return `海盗船队走了 ${q.d} 步${q.hits.length ? "，" + q.hits.map(h => h.cs ? `${who(h.p)}被抢${pack(h.cs) ? "走 " + pack(h.cs) : "，手里没牌"}` : h.war > q.d ? `${who(h.p)}打退了海盗，任选 1 张` : `${who(h.p)}和海盗打平`).join("；") : ""}`;
    case "raid": return q.war > q.d ? q.left ? `${w}打掉一个巢穴，还剩 ${q.left} 个` : `${w}夺回了堡垒` : `${w}攻打堡垒，海盗掷出 ${q.d}，沉了 ${q.lost.length} 条船`;
    // ---------- 城市与骑士 ----------
    case "draw": return `${who(q.p)}抽到${q.card ? `「${PROGS[q.card]}」` : `一张${TRACK[q.t]}进步牌`}${q.open ? "，算 1 分" : ""}`; case "siege": return q.win ? `蛮族来袭，骑士守住了：${q.force.reduce((a, b) => a + b, 0)} 比 ${q.cities}${q.medal !== null ? `，${who(q.medal)}成为卡坦守护者，得 1 分` : ""}` : `蛮族来袭，没守住：${q.force.reduce((a, b) => a + b, 0)} 比 ${q.cities}`;
    case "sack": return q.wall ? `${who(q.p)}的城市和城墙一起被毁，变回村庄` : `${who(q.p)}的一座城市变回了村庄`; case "improve": return `${w}建起了${STEP[q.t][q.n - 1]}`; case "metro": return q.from === null ? `${w}建成了${TRACK[q.t]}大都会，多 2 分` : `${w}把${TRACK[q.t]}大都会从${who(q.from)}那里抢了过来`;
    case "wall": return `${w}筑起一道城墙，手牌上限多 2 张`; case "recruit": return `${w}招募了一名骑士`; case "activate": return `${w}唤醒了一名骑士`; case "promote": return `${w}把骑士升成了${RANK[q.lv]}`; case "march": return q.hit === null ? `${w}调动了一名骑士` : `${w}的骑士赶走了${who(q.hit)}的骑士`;
    case "flee": return q.to === null ? `${who(q.p)}的骑士没地方去，回到了手边` : `${who(q.p)}的骑士退到了别处`; case "chase": return `${w}的骑士赶走了${q.what === "robber" ? "强盗" : "海盗"}`; case "toss": return `${who(q.p)}弃掉了 ${q.n} 张进步牌`; case "prog": return `${w}用了「${PROGS[q.card]}」`;
    case "gift": return `${who(q.p)}用引水渠拿了 1 ${RES[q.r]}`; case "give": return `${who(q.p)}给了${who(q.to)} ${q.cs ? pack(q.cs) : `${q.n} 张牌`}`; case "half": return `${who(q.p)}弃掉 ${pack(q.cs)}`; case "swap": return q.get === null ? `${who(q.p)}没有商品，${RES[q.r]}还给${w}` : `${w}用 1 ${RES[q.r]}和${who(q.p)}换到 1 ${RES[q.get]}`;
    case "spied": return q.got ? `${w}从${who(q.p)}那里拿走了${q.card ? `「${PROGS[q.card]}」` : "一张进步牌"}` : `${w}看了${who(q.p)}的进步牌，没有拿`; case "betray": return `${who(q.p)}的一名${RANK[q.lv]}叛变了`; case "defect": return `${w}白得一名${RANK[q.lv]}`;
  }
}
