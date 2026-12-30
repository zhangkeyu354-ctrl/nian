import { WONDER, type MapId } from "../../../../packages/catan/src/sea.ts";
import { LAND, RES, type Res } from "../../../../packages/catan/src/board.ts";
import type { Prog } from "../../../../packages/catan/src/knights.ts";
import type { Dev, News, View } from "../../../../packages/catan/src/engine.ts";
import { GOODS, type Deal, type Ev, type TbAsk, type War } from "../../../../packages/catan/src/tb.ts";
export const short = (n: string) => n.replace(/^电脑·/, "");
export const DEV: Record<Dev, { name: string; text: string; use: string }> = {
  knight: { name: "骑士", text: "把强盗赶到别的地上，再从旁边的一家偷一张资源。最先出满 3 个骑士的人得 2 分。", use: "派出骑士" },
  roads: { name: "修路队", text: "免费铺 2 段路。", use: "免费铺路" },
  plenty: { name: "丰收年", text: "从银行任意拿 2 张资源。", use: "拿这两张" },
  mono: { name: "垄断", text: "说一种资源，所有人手里的这种都归你。", use: "全部收走" },
  vp: { name: "名胜", text: "直接算 1 分，别人看不到。凑够分数时自动亮出来。", use: "" },
  swift: { name: "快速旅程", text: "这回合收尾时，马车能连着赶两趟。", use: "多赶一趟" },
};
/** 事件牌。中文名等授权版核对 */
export const EVENT: Record<Ev, { name: string; text: string }> = {
  day: { name: "晴朗的一天", text: "没有特别的事，照常收资源。" }, calm: { name: "风平浪静", text: "占着港口最多的人，从银行任选 1 张资源。" }, conflict: { name: "冲突", text: "骑士最多的人，随便挑一家抽 1 张资源。" }, quake: { name: "地震", text: "每人有一段路被震坏。没修好之前不能再铺路，修一段要 1 木材 1 砖块。" },
  plague: { name: "瘟疫", text: "这一次，每座城市只收 1 张资源。" }, good: { name: "好邻居", text: "每人给左手边的人 1 张资源，给哪种自己挑。" }, help: { name: "邻里互助", text: "分数最高的人，挑一个分数比自己低的人，给他 1 张资源。" }, year: { name: "丰收之年", text: "每人从银行任选 1 张资源。" },
  robber: { name: "强盗来袭", text: "和掷出 7 一样：手牌太多的弃一半，再把强盗移走。" }, flee: { name: "强盗逃跑", text: "强盗逃回沙漠，这次不偷牌。" }, joust: { name: "骑士比武", text: "用出骑士牌最多的人，从银行任选 1 张资源。" }, trade: { name: "贸易优势", text: "有最长的路的人，随便挑一家抽 1 张资源。" },
};
/** 蛮族来袭的发展牌：买到马上用 */
export const WAR: Record<War, { name: string; text: string }> = {
  levy: { name: "册封骑士", text: "在城堡四周的空边上，免费放一个骑士。" }, swift: { name: "快马骑士", text: "在岛上任意一条空边上，免费放一个骑士。" }, seize: { name: "擒获", text: "从任意一块岸边的地上，抓走 1 个蛮族。" }, turn: { name: "叛变", text: "得 2 枚金币，再把 2 个蛮族挪到别的岸边。" },
};
export const FISHY: Record<Deal, string> = { away: "强盗离岛", steal: "抽别人 1 张", take: "银行拿 1 张", road: "铺一段路", dev: "发展牌" };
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
export const pack = (a: readonly number[]) => a.flatMap((n, r) => n ? [r === 5 && a.length === 6 ? `${n} 枚金币` : `${n} ${RES[r]}`] : []).join("、");
/** 探险家与海盗：船上装的东西、任务和它们的 1 分标记 */
export const CARGO = { settler: "拓荒者", crew: "船员", fish: "鱼", spice: "香料" } as const;
export const QUEST = { lair: "海盗巢穴", fish: "为卡坦捕鱼", spice: "为卡坦运香料" } as const;
export const LEAD = { lair: "海盗克星", fish: "最佳渔夫", spice: "最佳香料商" } as const;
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
  EP1: { blurb: "带着拓荒者出海，先找到新大陆", more: ["这一盒每回合分三段：掷骰、行动、开船。行动时交易和建造；点「开船」以后每条船能走 4 步，付 1 羊毛再多走 2 步。", "没有城市，靠海的村庄可以升成港湾村，算 2 分，还能存放拓荒者。新船放在港湾村旁边。", "船一头碰到盖着的地就翻开它，领 1 张那里的资源；没有资源的地给 2 枚金币。翻开后这条船这回合就停下。", "船带着拓荒者，靠岸就能盖村庄，船和拓荒者一起留下。", "掷骰后什么都没领到，拿 1 枚金币。3 张相同的资源换 1 张别的或 1 枚金币；2 枚金币买 1 张资源，一回合两次。", "没有强盗、发展牌、港口和最长道路。先到 8 分的人赢。"] },
  EP2: { blurb: "金矿岛上有海盗，凑齐三名船员打下来", more: ["开局先放港湾村，再放村庄，最后放一条路和一条带着拓荒者的船。每人有 2 枚金币。", "金矿岛有海盗巢穴。船员花 1 羊毛 1 矿石。巢穴上站满 3 名船员，这回合结束时就打下来：出过人的都得 2 枚金币、任务前进一格；再各掷一颗骰子加上自己的人数，最高的人多前进一格，收回 1 名船员。", "打下来以后金矿会露出数字，旁边每座房子产 2 枚金币。", "掷出 7 的人把自己的海盗船放到海上，抢那里的一条船。别人的船经过要交 1 枚金币。停在旁边、还没动过的船可以掷骰赶它，掷出 6 就赶走。", "先到 12 分的人赢。"] },
  EP3: { blurb: "打海盗、捕鱼群，把鱼送到议会岛", more: ["鱼群上印着 1 到 6 的点数。每回合开船时可以掷一颗骰子，掷中哪个鱼群的点数，那里就来一网鱼。", "空船停到鱼群旁边装鱼，运到议会岛的船锚旁卸下，捕鱼任务前进一格。", "也有金矿岛的海盗巢穴。每条任务走得最远的人多 1 分，打平时先到的人留着。先到 15 分的人赢。"] },
  EP4: { blurb: "和香料村落交朋友，把香料运回来", more: ["发现香料村落，就放上和人数一样多的香料。船员上岸住下，换 1 袋香料；每人每个村落只能换一次，船员要一直留在那里。", "把香料运到议会岛的船锚旁，每袋让香料任务前进一格。", "住下以后还学会一种本领：每条船多走 1 步；赶海盗更容易；每回合用 1 张资源换 1 枚金币。", "也有捕鱼任务。先到 15 分的人赢。"] },
  EP5: { blurb: "打海盗、捕鱼、运香料，三条任务一起来", more: ["前面几个剧本的规则全都用上：金矿岛的巢穴、鱼群、香料村落，三条任务都能得分。", "每条任务走得最远的人多 1 分。先到 17 分的人赢。"] },
  TB1: { blurb: "岸边和湖边能捕鱼，攒够鱼换好处", more: ["房子盖在渔场或者湖边，掷出那里的数字就摸鱼：村庄摸 1 片，城市摸 2 片，每片上有 1 到 3 条鱼。湖上有四个数字：2、3、11、12，它自己不出资源。", "自己的回合里，花 2 条鱼把强盗赶出岛，3 条抽别人 1 张资源，4 条从银行任选 1 张，5 条免费铺一段路，7 条拿一张发展牌。多付的不找零。手里最多留 7 片。", "鱼里混着一只旧靴子。拿着它的人要多得 1 分才算赢，自己的回合里可以把它送给分数不比自己低的人。"] },
  TB2: { blurb: "沿河住下、架桥，换来金币和名声", more: ["在河边的地旁铺一段路或者盖一座村庄，得 1 枚金币。河口的边上不能铺路，只能架桥：付 1 木材 2 砖块，得 3 枚金币，桥也算一段路。每人最多 3 座桥。", "金币最多的人是「最富有的人」，多 1 分；几个人一样多就谁都不算。金币最少的每个人都是「穷人」，少 2 分。", "自己的回合里，2 枚金币换 1 张任选的资源，一回合最多两次；和银行换东西时，也可以换成 1 枚金币。沼泽不出资源，强盗从沼泽出发。"] },
  TB3: { blurb: "从绿洲牵出骆驼队，经过谁家谁得利", more: ["谁在自己的回合里盖了村庄或者升了城市，回合结束时大家就投票，决定下一头骆驼往哪走。用羊毛和小麦投，1 张算 1 票，票多的人说了算。没人投，就由盖房子的人决定。", "三支商队从绿洲的三个角出发，一头接一头往前走，走过的边不能再走。", "房子夹在两头骆驼中间，多算 1 分。路和骆驼在同一条边上，算最长的路时那一段当成 2 段。"] },
  TB4: { blurb: "蛮族从海上登陆，带上骑士把岸边夺回来", more: ["每盖好一座村庄或城市，就掷出三个不同的数字，那三块岸边的地各上来 1 个蛮族。一块地上站满 3 个就被占住：不出资源，旁边也不能再盖东西。房子四周全被占了，就倒下不算分。", "发展牌换了一套，买到马上用：放骑士、抓蛮族，或者让蛮族叛变。骑士站在边上，每个人最多 6 个。", "回合结束前可以移动骑士，每个最多走 3 条边，付 1 小麦能走 5 条。然后沿着海岸一块一块看：骑士比蛮族多，就把蛮族赶走，由出力的人分俘虏。每 2 个俘虏算 1 分。打完要掷一次骰子，站错地方的骑士会倒下，换回 3 枚金币。"] },
  TB5: { blurb: "赶着马车运货，在城堡、采石场、玻璃坊之间赚金币", more: ["第二座房子那里放上你的马车。每次回合结束时赶一趟：4 点移动力，走有路的边花 1 点，没路花 2 点，走别人的路还要给他 1 枚金币，有蛮族拦着再多花 2 点。付 1 小麦能多走 2 点。", "马车到了货场就停下装货。城堡要大理石和玻璃，采石场要工具，玻璃坊要沙子。送到了就得 1 分和金币，再装上新的货。", "付资源能升级马车：走得更远，一趟赚得更多，还能赶走挡路的蛮族。升到顶级多 1 分。", "这一局没有强盗。掷出 7 或者用骑士时，把一个蛮族挪到别的边上；挪到别人的路上，就从他那里抽 1 张。2 枚金币可以换 1 张资源。"] },
};
/** 换了剧本，有些牌的用法不一样 */
/** 商人与蛮族的三样小变化：名字、大厅里的一句话、怎么玩里的说明 */
export const VARY = {
  harbor: ["卡坦港口", "港口边的房子多，再得 2 分", "房子盖在港口边，村庄算 1 点、城市算 2 点。先到 3 点的人得 2 分，别人比他多就换给别人。这样分更好拿，所以获胜要多 1 分。"],
  robin: ["好心强盗", "不欺负 2 分以下的人", "强盗不能站到只有 2 分以下的人旁边，也不能偷他们。没有别的地方可去时，强盗回到沙漠。"],
  cards: ["事件牌", "翻牌代替掷骰子", "不掷骰子，翻一张事件牌：上面写着这回合的数字，有的还带一件事，比如地震、瘟疫、丰收之年。翻到「新年」就把牌重新洗一遍，所以每种数字出现几次更平均。"],
} as const;
export const devText = (k: Dev, map: MapId = "base") => k === "knight" && map === "SF7" ? { ...DEV.knight, text: "把离家最近的一条船改成战船。", use: "改成战船" } : k === "knight" && map === "TB5" ? { ...DEV.knight, text: "把一个蛮族挪到别的边上。挪到别人的路上，就从他那里抽一张资源。这一局没有「骑士最多」的奖励。", use: "派出骑士" } : k === "knight" && map.startsWith("SF") ? { ...DEV.knight, text: map === "SF8" ? DEV.knight.text : "把强盗赶到别的地上，或者把海盗开到别的海上，再从旁边的一家偷一张资源。最先出满 3 个骑士的人得 2 分。" } : k === "roads" && map.startsWith("SF") ? { ...DEV.roads, text: "免费铺 2 段路，或者造 2 条船，各来一个也行。", use: "免费铺路造船" } : DEV[k];
/** 一条动静说成一句话 */
export function line(q: News, v: View, who: (i: number) => string): string {
  const w = who(q.by);
  switch (q.k) {
    case "open": return v.phase === "port" ? `${w}先放港口` : v.opts.random || v.sv ? `${w}先摆` : "新手固定图"; case "place": return q.ships ? "每人一座村庄、一条船已经摆好" : "每人两座村庄、两段路已经摆好"; case "turn": return q.pair ? `${w}可以顺便建造` : `轮到${w}`; case "roll": return `${w}掷出 ${q.d[0] + q.d[1]}` + (q.ev === undefined || q.ev === null ? "" : q.ev === "ship" ? "，蛮族船前进一步" : `，${GATE[q.ev]}城门，看红骰 ${q.d[1]}`);
    case "gain": { const by = new Map<number, number[]>(); for (const x of q.list) { const a = by.get(x.p) ?? [0, 0, 0, 0, 0, 0, 0, 0]; a[x.r] += x.n; by.set(x.p, a); } const s = [...by].map(([p, a]) => `${who(p)}得 ${pack(a)}`).join("；"); return (s || "这次没人有收获") + (q.short?.length ? `。${q.short.map(r => RES[r]).join("、")}不够分` : ""); }
    case "road": return `${w}铺了一段路`; case "settle": return `${w}盖了一座${q.city ? "城市" : "村庄"}`; case "city": return `${w}把村庄升成了城市`; case "buy": return q.card ? `你买到「${DEV[q.card].name}」` : `${w}买了一张发展牌`;
    case "dev": return q.card === "plenty" ? `${w}用「丰收年」拿了${q.r!.map(r => RES[r]).join("和")}` : q.card === "mono" ? `${w}用「垄断」收走 ${q.take!.reduce((a, b) => a + b, 0)} 张${RES[q.r![0]]}` : `${w}用了「${DEV[q.card].name}」`;
    case "discard": return `${w}弃掉 ${pack(q.cs)}`; case "robber": return q.h < 0 ? "强盗离开了岛" : `${w}把强盗放到${LAND[v.board.hexes[q.h].t]}${v.board.hexes[q.h].n || ""}`; case "steal": return `${w}偷了${who(q.to)} 1 张${q.r === undefined ? "资源" : RES[q.r]}`;
    case "bank": return `${w}用 ${pack(q.give)}换到 ${pack(q.get)}`; case "trade": return `${w}拿 ${pack(q.give)}，和${who(q.to)}换到 ${pack(q.get)}`; case "offer": return `${w}想用 ${pack(q.give)}换 ${pack(q.want)}`;
    case "longest": return q.n ? `${w}有了最长的${v.sv ? "贸易路线" : "路"}，${q.n} 段` : `最长的${v.sv ? "贸易路线" : "路"}断了，暂时没人算`; case "army": return `${w}的骑士最多，有 ${q.n} 个`; case "win": return `${w}赢了`;
    case "ship": return `${w}造了一条船`; case "sail": return `${w}把一条船开到了别处`; case "reveal": return `${w}揭开迷雾，是${LAND[q.t]}${q.n || ""}${q.r === undefined ? "" : `，得 1 ${RES[q.r]}`}`; case "pick": return `${w}从金矿挑了 ${pack(q.cs)}`;
    case "pirate": return q.h < 0 ? `${w}把海盗赶回了港外` : `${w}把海盗开到了别处`; case "isle": return `${w}登上新的岛，多得 ${q.n} 分`; case "chip": return `${w}拿到了${q.what === "vp" ? "一枚奖章，算 1 分" : q.what === "dev" ? "一张发展牌" : "一座港口"}`;
    case "port": return `${w}放下了${q.t < 0 ? "3 换 1" : RES[q.t as Res] + " 2 换 1"}的港口`; case "cloth": { const by = new Map<number, number>(); for (const x of q.list) by.set(x.p, (by.get(x.p) ?? 0) + x.n); return [...by].map(([p, n]) => n ? `${who(p)}${q.tie ? "和村落通商，" : ""}得 ${n} 块布` : `${who(p)}和村落通商，布已经发完了`).join("；"); }
    case "lift": return `${w}偷了${who(q.to)} 1 块布`; case "war": return `${w}有了一条战船`; case "wonder": return `${w}开始盖${WONDER[q.w].name}`; case "level": return `${w}把${WONDER[q.w].name}盖到了第 ${q.n} 级`;
    case "fleet": return `海盗船队走了 ${q.d} 步${q.hits.length ? "，" + q.hits.map(h => h.cs ? `${who(h.p)}被抢${pack(h.cs) ? "走 " + pack(h.cs) : "，手里没牌"}` : h.war > q.d ? `${who(h.p)}打退了海盗，任选 1 张` : `${who(h.p)}和海盗打平`).join("；") : ""}`;
    case "raid": return q.war > q.d ? q.left ? `${w}打掉一个巢穴，还剩 ${q.left} 个` : `${w}夺回了堡垒` : `${w}攻打堡垒，海盗掷出 ${q.d}，沉了 ${q.lost.length} 条船`;
    // ---------- 商人与蛮族 ----------
    case "event": return `翻到「${EVENT[q.card].name}」，数字是 ${q.n}`; case "boon": return `${who(q.p)}从银行拿了 1 ${RES[q.r]}`; case "pass": return `${who(q.p)}给了${who(q.to)} 1 ${q.r === undefined ? "张资源" : RES[q.r]}`; case "quake": return `${who(q.p)}有一段路被震坏了`; case "mend": return `${w}修好了路`; case "strong": return q.from === null ? `${w}成为港务长，得 2 分` : `${w}从${who(q.from)}手里接过港务长，得 2 分`;
    case "token": return `${who(q.p)}得 ${q.n} 个交易标记`; case "force": return `${w}强行和${who(q.p)}换牌，先抽了 ${q.n} 张`; case "repay": return `${w}还给${who(q.to)} ${q.cs ? pack(q.cs) : "2 张资源"}`; case "sell": return `${w}用一张骑士换到 2 个交易标记`; case "mate": return `${w}替中立的一家${q.v === undefined ? "铺了一段路" : "盖了一座村庄"}`;
    case "fish": return q.list.map(x => `${who(x.p)}${x.n ? `捕到 ${x.cs ? x.cs.reduce((a, b) => a + b, 0) + " 条鱼" : x.n + " 片鱼"}` : ""}${x.boot ? `${x.n ? "，还" : ""}钓上一只旧靴子` : ""}`).join("；"); case "feast": return `${w}花 ${q.n} 条鱼，${q.what === "steal" ? `抽${who(q.p!)}一张` : q.what === "take" ? `拿了 1 ${RES[q.r!]}` : q.what === "away" ? "把强盗赶出了岛" : q.what === "road" ? "免费铺一段路" : "换一张发展牌"}`; case "boot": return `${w}把旧靴子送给了${who(q.to)}`;
    case "coins": return `${who(q.p)}得 ${q.n} 枚金币`; case "bridge": return `${w}架起一座桥`; case "coin": return `${w}花 2 枚金币买了 1 ${RES[q.r]}`; case "mint": return `${w}用 ${q.n} ${RES[q.give]}换到 1 枚金币`; case "bid": { const n = q.cs.reduce((a, b) => a + b, 0); return n ? `${who(q.p)}投了 ${n} 票` : `${who(q.p)}没有投票`; }
    case "vote": return q.w < 0 ? "票数凑到一起，商队的方向定了" : `${who(q.w)}说了算，由${who(q.w)}牵骆驼`; case "wagon": return `商队又往前走了一段，还剩 ${q.left} 头骆驼`; case "land": { const n = q.list.reduce((a, x) => a + x.hs.length, 0); return n ? `蛮族登陆：${q.list.filter(x => x.hs.length).map(x => x.d[0] + x.d[1]).join("、")} 号地各多了 1 个` : "这次没有蛮族上岸"; }
    case "levy": return q.none ? `${w}翻到「${WAR[q.card].name}」，用不上` : q.moves ? "蛮族挪了地方" : q.h !== undefined ? `${w}抓住 1 个蛮族` : q.e !== undefined ? `${who(q.q ?? q.by)}${(q.q ?? q.by) >= v.n ? "的" : "多了一个"}骑士${(q.q ?? q.by) >= v.n ? "也到了" : ""}` : `${w}买到「${WAR[q.card].name}」`; case "ride": return `${who(q.q)}的骑士走了 ${q.path.length - 1} 段${q.far ? "，付了 1 小麦" : ""}`;
    case "expel": { const g = q.got.flatMap((n, i) => n ? [`${who(i)}抓到 ${n} 个`] : []).join("，"); return `${v.board.hexes[q.h].n} 号地夺回来了：${g}${q.lost.length ? `。倒下 ${q.lost.length} 个骑士` : ""}`; } case "foe": return `${w}把一个蛮族挪到了别的边上`; case "refit": return `${w}把马车升到第 ${q.n + 1} 级`; case "swift": return `${w}用了「快速旅程」`;
    case "drive": return `${w}的马车走了 ${q.path.length - 1} 段${q.gold ? `，付 ${q.gold} 枚过路费` : ""}`; case "feed": return `${w}喂了马，多走 2 点`; case "beat": return q.ok ? `${w}掷出 ${q.d}，赶走了蛮族` : `${w}掷出 ${q.d}，没赶走蛮族`; case "deliver": return q.good === null ? `${w}在${LAND[v.board.hexes[q.h].t]}装上了货` : `${w}送到 1 件${GOODS[q.good]}，得 1 分和 ${q.gold} 枚金币`;
    // ---------- 城市与骑士 ----------
    case "draw": return `${who(q.p)}抽到${q.card ? `「${PROGS[q.card]}」` : `一张${TRACK[q.t]}进步牌`}${q.open ? "，算 1 分" : ""}`; case "siege": return q.win ? `蛮族来袭，骑士守住了：${q.force.reduce((a, b) => a + b, 0)} 比 ${q.cities}${q.medal !== null ? `，${who(q.medal)}成为卡坦守护者，得 1 分` : ""}` : `蛮族来袭，没守住：${q.force.reduce((a, b) => a + b, 0)} 比 ${q.cities}`;
    case "sack": return q.wall ? `${who(q.p)}的城市和城墙一起被毁，变回村庄` : `${who(q.p)}的一座城市变回了村庄`; case "improve": return `${w}建起了${STEP[q.t][q.n - 1]}`; case "metro": return q.from === null ? `${w}建成了${TRACK[q.t]}大都会，多 2 分` : `${w}把${TRACK[q.t]}大都会从${who(q.from)}那里抢了过来`;
    case "wall": return `${w}筑起一道城墙，手牌上限多 2 张`; case "recruit": return `${w}招募了一名骑士`; case "activate": return `${w}唤醒了一名骑士`; case "promote": return `${w}把骑士升成了${RANK[q.lv]}`; case "march": return q.hit === null ? `${w}调动了一名骑士` : `${w}的骑士赶走了${who(q.hit)}的骑士`;
    case "flee": return q.to === null ? `${who(q.p)}的骑士没地方去，回到了手边` : `${who(q.p)}的骑士退到了别处`; case "chase": return `${w}的骑士赶走了${q.what === "robber" ? "强盗" : "海盗"}`; case "toss": return `${who(q.p)}弃掉了 ${q.n} 张进步牌`; case "prog": return `${w}用了「${PROGS[q.card]}」`;
    case "gift": return `${who(q.p)}用引水渠拿了 1 ${RES[q.r]}`; case "give": return `${who(q.p)}给了${who(q.to)} ${q.cs ? pack(q.cs) : `${q.n} 张牌`}`; case "half": return `${who(q.p)}弃掉 ${pack(q.cs)}`; case "swap": return q.get === null ? `${who(q.p)}没有商品，${RES[q.r]}还给${w}` : `${w}用 1 ${RES[q.r]}和${who(q.p)}换到 1 ${RES[q.get]}`;
    case "spied": return q.got ? `${w}从${who(q.p)}那里拿走了${q.card ? `「${PROGS[q.card]}」` : "一张进步牌"}` : `${w}看了${who(q.p)}的进步牌，没有拿`; case "betray": return `${who(q.p)}的一名${RANK[q.lv]}叛变了`; case "defect": return `${w}白得一名${RANK[q.lv]}`;
    case "quay": return q.free ? `${w}放下了港湾村` : `${w}把村庄升成了港湾村`; case "launch": return `${w}造了一条船${q.scrap !== undefined ? "，撤回一条旧船" : ""}`; case "hire": return `${w}招了一名${CARGO[q.what]}`; case "voyage": return `${w}的船开了 ${q.path.length - 1} 步${q.toll ? "，给海盗交了 1 枚金币" : ""}`; case "wool": return `${w}用 1 羊毛让船多走 2 步`;
    case "find": return `${w}发现了${LAND[q.t]}${q.t === "I" ? ` ${q.n} 点` : q.n ? `（${q.n}）` : ""}，得到 ${q.r !== undefined ? `1 ${RES[q.r]}` : "2 枚金币"}`; case "shift": return `${w}在港湾村装卸货物`; case "land2": return q.skill ? `${w}的船员在香料村落住下${q.sack ? "，换到 1 袋香料" : ""}` : `${w}派 ${q.n} 名船员登上海盗巢穴`; case "embark": return `${w}接回 ${q.n} 名船员`;
    case "found": return `${w}的拓荒者上岸盖了村庄`; case "cast": return q.h === null ? `${w}找鱼掷出 ${q.d}，没有鱼来` : `${w}找鱼掷出 ${q.d}，来了一网鱼`; case "haul": return `${w}把鱼装上了船`; case "council": return `${w}把${q.what === "fish" ? "一网鱼" : `${q.n} 袋香料`}送到了议会岛`; case "hunt": return q.ok ? `${w}掷出 ${q.d}，赶走了海盗船` : `${w}掷出 ${q.d}，没赶走海盗船`;
    case "corsair": return `${w}放出了海盗船${q.fish ? "，那里的鱼吓跑了" : ""}`; case "rob": return `${w}抢了${who(q.to)} ${q.gold ? "1 枚金币" : q.r !== undefined ? `1 ${RES[q.r]}` : "1 张牌"}`; case "income": { const g = new Map<number, number>(); for (const x of q.list) g.set(x.p, (g.get(x.p) ?? 0) + x.n); return [...g].map(([p, n]) => `${who(p)}得 ${n} 枚金币`).join("，"); } case "conquer": return `海盗巢穴打下来了，${who(q.hero)}立了头功`; case "lead": return `${w}成了${LEAD[q.q]}，多 1 分`; case "quick": return `${w}用 1 ${RES[q.give]}换到 1 枚金币`;
  }
}
/** 等别人回话时说他们在忙什么 */
export const WAITS: Record<TbAsk["k"], string> = { boon: "从银行挑资源", rob: "挑一家抽牌", quake: "选震坏的路", give: "挑一张送给邻居", help: "挑人帮忙", swap: "看鱼换不换", repay: "挑两张还回去", bid: "投票", site: "选商队的方向", lay: "牵骆驼", levy: "放骑士", seize: "抓蛮族", turn: "调动叛变的蛮族", oust: "赶蛮族" };
