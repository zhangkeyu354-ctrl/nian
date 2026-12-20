// 2026-12-20 实物数值转录；不包含任何参考照片。详见 docs/harmonies/扩展数据核对表.md。
import type { HmCard } from './cards.ts';
export type HmExpansionCard = HmCard & {band:number;src:string};
export type HmSanctuary = {id:number;zh:string;stack:number[];colors:number[];src:string};
type Point = {q:number;r:number};
// points 为引擎使用的方块数升序（与卡面从上往下的印刷顺序相反）；0 是建筑底层通配。

export const PULSE_CARDS: HmExpansionCard[] = [
  {"id":100,"en":"Piranha","zh":"食人鱼","spirit":false,"points":[6,13],"pattern":[[0,0,[1]],[-1,0,[3,3,4]],[-2,1,[5]]],"band":1,"src":"01-律动-10张正面.jpg 第1排第1张"},
  {"id":101,"en":"Axolotl","zh":"美西螈","spirit":false,"points":[7,16],"pattern":[[0,0,[1]],[0,-1,[3,4]],[-1,0,[2,2]]],"band":1,"src":"01-律动-10张正面.jpg 第1排第2张"},
  {"id":102,"en":"Robin","zh":"知更鸟","spirit":false,"points":[4,10,17],"pattern":[[0,0,[0,6]],[-1,0,[4]],[-1,1,[2]]],"band":6,"src":"01-律动-10张正面.jpg 第1排第3张"},
  {"id":103,"en":"Gull","zh":"海鸥","spirit":false,"points":[5,11],"pattern":[[0,0,[0,6]],[-1,0,[5]],[-2,1,[1]]],"band":6,"src":"01-律动-10张正面.jpg 第1排第4张"},
  {"id":104,"en":"Tiger","zh":"老虎","spirit":false,"points":[3,10,16],"pattern":[[0,0,[4]],[-1,0,[2]],[-2,1,[1]]],"band":4,"src":"01-律动-10张正面.jpg 第1排第5张"},
  {"id":105,"en":"Chameleon","zh":"变色龙","spirit":false,"points":[4,8,15],"pattern":[[0,0,[4]],[-1,1,[1]],[1,0,[5]]],"band":4,"src":"01-律动-10张正面.jpg 第2排第1张"},
  {"id":106,"en":"Camel","zh":"骆驼","spirit":false,"points":[4,9,16],"pattern":[[0,0,[2]],[-1,1,[0,6]],[1,0,[5]]],"band":2,"src":"01-律动-10张正面.jpg 第2排第2张"},
  {"id":107,"en":"Yak","zh":"牦牛","spirit":false,"points":[7,16],"pattern":[[0,0,[2,2]],[-1,0,[1]],[1,0,[5]]],"band":2,"src":"01-律动-10张正面.jpg 第2排第3张"},
  {"id":108,"en":"Panda","zh":"熊猫","spirit":false,"points":[5,13],"pattern":[[0,0,[5]],[-1,0,[3,3,4]],[-1,1,[2]]],"band":5,"src":"01-律动-10张正面.jpg 第2排第4张"},
  {"id":109,"en":"Beetle","zh":"甲虫","spirit":false,"points":[5,12],"pattern":[[0,0,[5]],[-1,0,[0,6]],[1,0,[2]]],"band":5,"src":"01-律动-10张正面.jpg 第2排第5张"},
];

export const TREX_CARD: HmExpansionCard = {"id":42,"en":"Tyrannosaurus Rex","zh":"霸王龙自然之灵","spirit":true,"points":[],"pattern":[[0,0,[5]],[-1,0,[2,2,2]],[1,0,[3,3,4]]],"band":5,"src":"03-霸王龙/02-cwowd-赠卡近照.jpeg（唯一正面）；Hobby Japan 发行活动：计分示例、单人太阳"};

export const SPRITE_CARDS: HmExpansionCard[] = [
  {"id":110,"en":"Whisper 1","zh":"原野精灵一","spirit":false,"points":[],"pattern":[[0,0,[5]],[1,0,[6]]],"band":5,"src":"02-共鸣渐强-10张精灵正面.jpg 第1排第1张"},
  {"id":111,"en":"Whisper 2","zh":"建筑精灵一","spirit":false,"points":[],"pattern":[[0,0,[0,6]],[1,0,[3]]],"band":6,"src":"02-共鸣渐强-10张精灵正面.jpg 第1排第2张"},
  {"id":112,"en":"Whisper 3","zh":"山地精灵一","spirit":false,"points":[],"pattern":[[0,0,[2]],[1,0,[1]]],"band":2,"src":"02-共鸣渐强-10张精灵正面.jpg 第1排第3张"},
  {"id":113,"en":"Whisper 4","zh":"林地精灵一","spirit":false,"points":[],"pattern":[[0,0,[4]],[1,0,[2]]],"band":4,"src":"02-共鸣渐强-10张精灵正面.jpg 第1排第4张"},
  {"id":114,"en":"Whisper 5","zh":"水域精灵一","spirit":false,"points":[],"pattern":[[0,0,[1]],[1,0,[5]]],"band":1,"src":"02-共鸣渐强-10张精灵正面.jpg 第1排第5张"},
  {"id":115,"en":"Whisper 6","zh":"原野精灵二","spirit":false,"points":[],"pattern":[[0,0,[5]],[1,0,[3]]],"band":5,"src":"02-共鸣渐强-10张精灵正面.jpg 第2排第1张"},
  {"id":116,"en":"Whisper 7","zh":"建筑精灵二","spirit":false,"points":[],"pattern":[[0,0,[0,6]],[1,0,[4]]],"band":6,"src":"02-共鸣渐强-10张精灵正面.jpg 第2排第2张"},
  {"id":117,"en":"Whisper 8","zh":"山地精灵二","spirit":false,"points":[],"pattern":[[0,0,[2]],[1,0,[3,4]]],"band":2,"src":"02-共鸣渐强-10张精灵正面.jpg 第2排第3张"},
  {"id":118,"en":"Whisper 9","zh":"林地精灵二","spirit":false,"points":[],"pattern":[[0,0,[3,4]],[1,0,[1]]],"band":4,"src":"02-共鸣渐强-10张精灵正面.jpg 第2排第4张"},
  {"id":119,"en":"Whisper 10","zh":"水域精灵二","spirit":false,"points":[],"pattern":[[0,0,[1]],[1,0,[3]]],"band":1,"src":"02-共鸣渐强-10张精灵正面.jpg 第2排第5张"},
];

export const SANCTUARIES: HmSanctuary[] = [
  {"id":0,"zh":"风车","stack":[5,3,3,6],"colors":[6,5],"src":"03-保护区-10块建设面.jpg 第1排第1张；完成面05 第1排第2块"},
  {"id":1,"zh":"冰瀑","stack":[2,2,1,1],"colors":[1,2],"src":"03-保护区-10块建设面.jpg 第1排第2张；完成面04 第1排第1块"},
  {"id":2,"zh":"温泉","stack":[5,1,1,1],"colors":[1,5],"src":"03-保护区-10块建设面.jpg 第1排第3张；完成面05 第1排第1块"},
  {"id":3,"zh":"花树","stack":[2,2,3,4],"colors":[4,2],"src":"03-保护区-10块建设面.jpg 第1排第4张；完成面05 第2排第1块"},
  {"id":4,"zh":"林间木屋","stack":[3,3,6,4],"colors":[4,6],"src":"03-保护区-10块建设面.jpg 第1排第5张；完成面04 第2排第2块"},
  {"id":5,"zh":"沼泽大树","stack":[1,3,4,4],"colors":[4,1],"src":"03-保护区-10块建设面.jpg 第2排第1张；完成面04 第1排第2块"},
  {"id":6,"zh":"梯田","stack":[4,4,5,5],"colors":[5,4],"src":"03-保护区-10块建设面.jpg 第2排第2张；完成面05 第2排第2块"},
  {"id":7,"zh":"峡谷","stack":[5,5,2,2],"colors":[2,5],"src":"03-保护区-10块建设面.jpg 第2排第3张；完成面04 第2排第3块"},
  {"id":8,"zh":"崖上建筑","stack":[3,6,2,2],"colors":[2,6],"src":"03-保护区-10块建设面.jpg 第2排第4张；完成面04 第1排第3块"},
  {"id":9,"zh":"水上屋","stack":[1,1,3,6],"colors":[6,1],"src":"03-保护区-10块建设面.jpg 第2排第5张；完成面04 第2排第1块"},
];

export const C_CELLS: Point[] = [
  {"q":0,"r":0},
  {"q":0,"r":1},
  {"q":0,"r":2},
  {"q":1,"r":-1},
  {"q":1,"r":0},
  {"q":1,"r":1},
  {"q":1,"r":2},
  {"q":2,"r":-2},
  {"q":2,"r":-1},
  {"q":2,"r":0},
  {"q":2,"r":1},
  {"q":3,"r":-3},
  {"q":3,"r":-2},
  {"q":3,"r":0},
  {"q":3,"r":1},
  {"q":4,"r":-3},
  {"q":4,"r":-2},
  {"q":4,"r":-1},
  {"q":4,"r":0},
  {"q":5,"r":-3},
  {"q":5,"r":-2},
  {"q":5,"r":-1},
  {"q":5,"r":0},
  {"q":6,"r":-3},
  {"q":6,"r":-2},
  {"q":6,"r":-1},
];

export const D_CELLS: Point[] = [
  {"q":0,"r":0},
  {"q":0,"r":1},
  {"q":1,"r":-1},
  {"q":1,"r":0},
  {"q":1,"r":1},
  {"q":2,"r":-1},
  {"q":2,"r":0},
  {"q":2,"r":1},
  {"q":3,"r":-2},
  {"q":3,"r":-1},
  {"q":3,"r":0},
  {"q":3,"r":1},
  {"q":4,"r":-2},
  {"q":4,"r":-1},
  {"q":4,"r":0},
  {"q":5,"r":-3},
  {"q":5,"r":-2},
  {"q":5,"r":-1},
  {"q":5,"r":0},
  {"q":6,"r":-4},
  {"q":6,"r":-3},
  {"q":6,"r":-2},
  {"q":6,"r":-1},
  {"q":7,"r":-4},
  {"q":7,"r":-3},
];

export const D_DRY: number[] = [3,5,6,7,8,9,10,11,12,13,14,15,16,17,18,20,21,22];
