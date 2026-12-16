import type { Count } from "./engine.ts";
type Recipe={name:string;needs:Count;copies:number;feature?:boolean;easy?:boolean};
/** Original author demonstration deck, NOT the retail deck. Unrelated expansions live in separate data modules. */
export const demoMenu:Recipe[]=[
 {name:"晨雾浓缩",needs:{coffee:1},copies:2,easy:true},
 {name:"吧台短萃",needs:{coffee:1,water:1},copies:2,easy:true},
 {name:"小杯热牛奶",needs:{milk:1,steam:1},copies:4},
 {name:"冰井清茶",needs:{tea:1,water:1,ice:1},copies:4},
 {name:"松露可可",needs:{chocolate:1,milk:1,steam:1},copies:4},
 {name:"蜜糖冰乳",needs:{caramel:1,ice:1,milk:1},copies:4},
 {name:"街角黑咖",needs:{coffee:1,water:1,steam:1},copies:6},
 {name:"深烘拿铁",needs:{coffee:2,milk:1},copies:4},
 {name:"雪顶摩卡",needs:{coffee:1,chocolate:1,ice:1},copies:4},
 {name:"小满青茶",needs:{tea:1,water:1},copies:4},
 {name:"晚风冷萃",needs:{coffee:1,ice:1,water:1},copies:6},
 {name:"琥珀烤奶",needs:{caramel:1,milk:1,steam:1},copies:4},
 {name:"茶野云朵",needs:{tea:1,milk:1,steam:1},copies:4},
 {name:"可可布丁杯",needs:{chocolate:1,caramel:1,milk:1},copies:4},
 {name:"双冰美式",needs:{coffee:1,ice:2,water:1},copies:4,feature:true},
 {name:"深夜巧咖",needs:{coffee:1,chocolate:1,milk:1,steam:1},copies:4,feature:true},
 {name:"金糖厚乳",needs:{caramel:2,milk:1,steam:1},copies:4,feature:true},
 {name:"泉水冷茶",needs:{tea:2,water:1,ice:1},copies:4,feature:true},
 {name:"焙焦奶霜",needs:{caramel:1,coffee:1,milk:1,ice:1},copies:4,feature:true},
 {name:"薄雾冷巧",needs:{chocolate:1,water:1,milk:1,ice:1},copies:4,feature:true},
];
