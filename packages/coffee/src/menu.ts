import type { Count } from "./engine.ts";
type Recipe={name:string;needs:Count;copies:number;feature?:boolean;easy?:boolean};
/**
 * Coffee Rush 基础版订单卡（配方、张数、特色单），共 80 张。
 * 来源：TTS 创意工坊模组 3218783580（作者 hanul）里每张订单卡的配方编码与 special 标签，再对照模组卡图核对卡名；
 * 张数与 namu.wiki「커피 러시」주문 카드 목록一致。该模组缺「Espresso」2 张，其配方（咖啡豆 1、蒸汽 1）取自官方英文规则书第 7 页
 * 「Optional Rules」配图；规则书没写它是不是特色单，按同页简单卡处理为普通单。
 * 官方「开局均衡」：Ristretto 2 + Espresso 2 共 4 张，每人一张放第 1 格，其余移出本局。
 * 只录入游戏数据（饮品名与配方），不含官方卡图。
 */
export const RETAIL_TOTAL=80;
export const demoMenu:Recipe[]=[
 {name:"芮斯崔朵",needs:{coffee:1,steam:1},copies:2,easy:true},
 {name:"意式浓缩",needs:{coffee:1,steam:1},copies:2,easy:true},
 {name:"双份浓缩",needs:{coffee:2,steam:1},copies:4},
 {name:"美式咖啡",needs:{coffee:1,water:1,steam:1},copies:3},
 {name:"冰美式",needs:{coffee:1,water:1,ice:1},copies:3},
 {name:"冷萃咖啡",needs:{coffee:1,water:1,ice:1},copies:2},
 {name:"拿铁",needs:{coffee:1,milk:1,steam:1},copies:2},
 {name:"冰拿铁",needs:{coffee:1,milk:1,ice:1},copies:2},
 {name:"维也纳咖啡",needs:{coffee:1,milk:1,steam:1},copies:2},
 {name:"冰维也纳咖啡",needs:{coffee:1,milk:1,ice:1},copies:2},
 {name:"康宝蓝",needs:{coffee:1,milk:1,steam:1},copies:2},
 {name:"拿铁玛奇朵",needs:{coffee:1,milk:1,steam:1},copies:2},
 {name:"摩卡",needs:{coffee:1,chocolate:1,milk:1,steam:1},copies:2,feature:true},
 {name:"冰摩卡",needs:{coffee:1,chocolate:1,milk:1,ice:1},copies:2,feature:true},
 {name:"摩卡奇诺",needs:{coffee:1,chocolate:1,milk:1,steam:1},copies:2,feature:true},
 {name:"冰摩卡奇诺",needs:{coffee:1,chocolate:1,milk:1,ice:1},copies:2,feature:true},
 {name:"焦糖玛奇朵",needs:{coffee:1,caramel:1,milk:1,steam:1},copies:2,feature:true},
 {name:"冰焦糖玛奇朵",needs:{coffee:1,caramel:1,milk:1,ice:1},copies:2,feature:true},
 {name:"焦糖拿铁",needs:{coffee:1,caramel:1,milk:1,steam:1},copies:2,feature:true},
 {name:"冰焦糖拿铁",needs:{coffee:1,caramel:1,milk:1,ice:1},copies:2,feature:true},
 {name:"焦糖冰咖啡",needs:{coffee:1,caramel:1,ice:1},copies:6},
 {name:"焦糖冰沙",needs:{coffee:1,caramel:1,milk:1,ice:1},copies:2,feature:true},
 {name:"巧克力奶昔",needs:{chocolate:1,milk:1,ice:1},copies:2},
 {name:"巧克力拿铁",needs:{chocolate:1,milk:1,steam:1},copies:2},
 {name:"冰巧克力拿铁",needs:{chocolate:1,milk:1,ice:1},copies:2},
 {name:"热可可",needs:{chocolate:1,milk:1,steam:1},copies:2},
 {name:"冰可可",needs:{chocolate:1,milk:1,ice:1},copies:2},
 {name:"绿茶",needs:{tea:1,water:1,steam:1},copies:3,feature:true},
 {name:"冰绿茶",needs:{tea:1,water:1,ice:1},copies:3,feature:true},
 {name:"红茶",needs:{tea:1,water:1,steam:1},copies:3,feature:true},
 {name:"冰红茶",needs:{tea:1,water:1,ice:1},copies:3,feature:true},
 {name:"奶茶",needs:{tea:1,milk:1,steam:1},copies:3},
 {name:"冰奶茶",needs:{tea:1,milk:1,ice:1},copies:3},
];
