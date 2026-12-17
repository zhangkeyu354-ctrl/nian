import {describe,expect,it} from "vitest";
import {apply,setup,type CoffeeState} from "../src/engine.ts";
import {coffeeBotMove,bestPour} from "../src/bot.ts";
const seeded=(seed:number)=>{let r=seed;return (m:number)=>{r=(r*1103515245+12345)%2147483648;return r%m;};};
describe("胡闹咖啡厅人机",()=>{
 it.each([2,3,4])("%i 人全由人机营业到打烊（基础版和蛋糕扩展）",n=>{
  for(const cake of [null,{pairs:true,long:false,slots:5 as const,choose:true}])for(let k=0;k<3;k++){
   const s:CoffeeState=setup(n,k%2===0,seeded(n*10+k),0,cake);let served=0;
   for(let i=0;i<3000&&s.phase!=="finished";i++){
    const m=coffeeBotMove(s,s.turn);expect(m).not.toBeNull();
    if(m!.type==="SERVE")served++;
    apply(s,s.turn,m!);
   }
   expect(s.phase).toBe("finished");
   expect(served).toBeGreaterThan(0);
  }
 });
 it("托盘刚好凑齐一杯时会分进去并出餐",()=>{
  const s=setup(2,false,seeded(3));
  const p=s.seats[0];p.cups=[{},{},{}];p.orders=[[{uid:999,name:"测试",needs:{coffee:1,milk:1},feature:false}],[],[],[]];
  const pour=bestPour(s,0,{coffee:1,milk:1});
  expect(pour.plan.some(x=>x.coffee===1&&x.milk===1)).toBe(true);
  s.turn=0;s.phase="order";p.cups=[{coffee:1,milk:1},{},{}];
  expect(coffeeBotMove(s,0)).toEqual({type:"SERVE",orders:[999,null,null]});
 });
});
