// 隔离在本脚本进程，先固定小游戏等模块加载时捕获的随机源。
let r = 1;
Math.random = () => ((r = (Math.imul(r,1664525)+1013904223)>>>0) / 4294967296);
const { create, apply, VEHICLES, waiting, leader, botAct } = await import("../packages/rich-town/src/index.ts");
// 六个座位轮换五种专购策略和不用随身店的基线。地图商店、手牌和其他决策照常。
const choices = [...VEHICLES, null];
for (const map of [0,1]) {
  const wins = choices.map(()=>0), buys = choices.map(()=>0);
  for (let seed=1;seed<=60;seed++) for (let offset=0;offset<6;offset++) {
    r = seed;
    const s = create(6,seed,{map,mode:{garage:true}});
    for (let step=0;!s.over;step++) {
      if (step>30000) throw Error("对局未结束");
      const p=waiting(s)[0], i=(p+offset)%6, v=choices[i];
      const action=botAct(s,p,{vehicle:v?.id??"none"});
      if (action.a==="vehicle") buys[i]++;
      const error=apply(s,p,action);
      if (error) throw Error(error);
    }
    wins[(leader(s)[0]+offset)%6]++;
  }
  console.log({map,choices:choices.map(v=>v?.id??"none"),wins,buys});
}
