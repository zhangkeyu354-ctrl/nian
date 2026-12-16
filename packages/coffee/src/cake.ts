import type { Count } from "./engine.ts";
/**
 * 蛋糕扩展（Piece of Cake / 케이크 타임）卡牌数据。
 * 规则：韩国桌游官方英文规则书（cdnfile.koreaboardgames.com，Coffee Rush Piece Of Cake_Rules_EN_web.pdf）。
 * 卡牌：TTS 创意工坊模组 3218783580（作者 hanul，2026-12-14 版「Coffee Rush + Expansion」）的
 * 「Expansion Orders」30 张与「Cake Cards」60 张，配方取卡牌描述栏编码，卡名与效果照卡图逐张核对。
 * 规则书第 4 页举的 7 种蛋糕卡与实际卡牌不同（像旧版文字），这里以卡图为准。只录入数据，不含官方卡图。
 */
export const cakeOrders:{name:string;needs:Count;copies:number;feature?:boolean}[]=[
 {name:"低因咖啡",needs:{coffee:1,water:1,steam:1},copies:2},
 {name:"冰低因咖啡",needs:{coffee:1,water:1,ice:1},copies:2},
 {name:"香草拿铁",needs:{coffee:1,milk:1,steam:1},copies:2},
 {name:"冰香草拿铁",needs:{coffee:1,milk:1,ice:1},copies:2},
 {name:"美式加浓",needs:{coffee:2,steam:1},copies:2},
 {name:"冰美式加浓",needs:{coffee:2,ice:1},copies:2},
 {name:"摩洛奇诺",needs:{coffee:1,chocolate:1,milk:1,steam:1},copies:3,feature:true},
 {name:"冰摩洛奇诺",needs:{coffee:1,chocolate:1,milk:1,ice:1},copies:3,feature:true},
 {name:"海盐焦糖拿铁",needs:{coffee:1,caramel:1,milk:1,steam:1},copies:3,feature:true},
 {name:"冰海盐焦糖拿铁",needs:{coffee:1,caramel:1,milk:1,ice:1},copies:3,feature:true},
 {name:"焦糖巧克力",needs:{caramel:1,chocolate:1,milk:1,steam:1},copies:3,feature:true},
 {name:"冰焦糖巧克力",needs:{caramel:1,chocolate:1,milk:1,ice:1},copies:3,feature:true},
];
export type CakeKind=
 |"tea"|"chocolate"|"caramel"|"water"|"milk"|"steam"|"ice"|"coffee" // 得 1 份对应原料
 |"any"        // 加料巧克力豆蛋糕：得 1 份任选原料
 |"swap"       // 自选配料马卡龙：弃本回合拿到的 3 份原料，换 2 份任选
 |"x-corners"  // 角落蓝莓：本回合四角取料加倍
 |"x-special"  // 特色蓝莓：本回合焦糖、巧克力、水、茶叶格加倍
 |"x-coffee"   // 双倍咖啡芝士：本回合咖啡豆格加倍
 |"x-occupied" // 草莓巧克力合作：本回合有别人棋子的格加倍
 |"diagonal"   // 大步草莓巧克力：本回合可斜走
 |"teleport"   // 惊喜樱桃奶油：移动前把棋子放到任意格，不取该格原料
 |"bloom"      // 迟开樱桃巧克力：把队列里 1 张订单移到第 1 格
 |"help"       // 帮手樱桃巧克力：从一个有别人棋子的格拿 1 份原料
 |"review"     // 好评巧克力豆：弃 1 个冲刺币，抽 2 张蛋糕卡
 |"rush"       // 冲刺马卡龙：连同本卡弃 3 张蛋糕卡，得 2 个冲刺币
 |"triple"     // 三拼：升级时连同本卡弃 3 张蛋糕卡，顶 1 张已完成订单
 |"assorted";  // 冲刺拼盘：升级时弃本卡和 1 个冲刺币，顶 1 张已完成订单
export const cakeDeck:{kind:CakeKind;copies:number}[]=[
 {kind:"tea",copies:2},{kind:"chocolate",copies:2},{kind:"caramel",copies:2},{kind:"water",copies:2},
 {kind:"milk",copies:2},{kind:"steam",copies:2},{kind:"ice",copies:2},{kind:"coffee",copies:4},
 {kind:"any",copies:2},{kind:"swap",copies:4},{kind:"x-corners",copies:3},{kind:"x-special",copies:3},
 {kind:"x-coffee",copies:4},{kind:"x-occupied",copies:3},{kind:"diagonal",copies:3},{kind:"teleport",copies:4},
 {kind:"bloom",copies:4},{kind:"help",copies:2},{kind:"review",copies:2},{kind:"rush",copies:2},
 {kind:"triple",copies:3},{kind:"assorted",copies:3},
];
export const CAKE_TOKENS=32;
/** 开局按人数随机移出的基础订单张数（长局变体不移出）。 */
export const cakeRemoval:Record<number,number>={2:30,3:20,4:10};
export const cakeNames:Record<CakeKind,string>={
 tea:"莓果茶蛋糕",chocolate:"莓果巧克力蛋糕",caramel:"莓果焦糖蛋糕",water:"莓果水蛋糕",milk:"草莓牛奶蛋糕",steam:"草莓蒸汽蛋糕",ice:"草莓冰蛋糕",coffee:"咖啡芝士蛋糕",
 any:"加料巧克力豆蛋糕",swap:"自选配料马卡龙",
 "x-corners":"角落蓝莓蛋糕","x-special":"特色蓝莓蛋糕","x-coffee":"双倍咖啡芝士蛋糕","x-occupied":"草莓巧克力合作蛋糕",
 diagonal:"大步草莓巧克力蛋糕",teleport:"惊喜樱桃奶油蛋糕",bloom:"迟开樱桃巧克力蛋糕",help:"帮手樱桃巧克力蛋糕",
 review:"好评巧克力豆蛋糕",rush:"冲刺马卡龙",triple:"三拼蛋糕",assorted:"冲刺拼盘蛋糕",
};
export const cakeText:Record<CakeKind,string>={
 tea:"得 1 份茶叶",chocolate:"得 1 份巧克力",caramel:"得 1 份焦糖",water:"得 1 份水",milk:"得 1 份牛奶",steam:"得 1 份蒸汽",ice:"得 1 份冰块",coffee:"得 1 份咖啡豆",
 any:"得 1 份任选原料",swap:"弃本回合拿到的 3 份原料，换 2 份任选原料",
 "x-corners":"本回合四个角落格取料加倍","x-special":"本回合焦糖、巧克力、水、茶叶格取料加倍","x-coffee":"本回合咖啡豆格取料加倍","x-occupied":"本回合有别人棋子的格取料加倍",
 diagonal:"本回合可以斜走",teleport:"移动前把店员放到任意空格，不取该格原料",bloom:"把队列里 1 张订单移到第 1 格",help:"从一个有别人店员的格拿 1 份原料；双人局也可以选自己本回合不动的店员所在格",
 review:"弃 1 个冲刺币，抽 2 张蛋糕卡",rush:"连同本卡弃 3 张蛋糕卡，得 2 个冲刺币",triple:"升级时连同本卡弃 3 张蛋糕卡，顶 1 张已完成订单",assorted:"升级时弃本卡和 1 个冲刺币，顶 1 张已完成订单",
};
