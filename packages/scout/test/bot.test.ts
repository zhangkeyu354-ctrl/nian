import {describe,expect,it} from "vitest";
import {apply,start} from "../src/index.ts";
import {scoutBotMove} from "../src/bot.ts";
describe("马戏星探人机",()=>{
 it("2–5 人全由人机演完整场，每步都合法",()=>{
  for(let n=2;n<=5;n++)for(let k=0;k<10;k++){
   let s=start(n,7000+k*13+n,k%n);
   for(let i=0;i<4000&&s.phase!=="over";i++){
    if(s.phase==="score"){s=apply(s,0,{type:"NEXT"});continue;}
    const seat=s.phase==="orient"?s.ready.indexOf(false):s.active;
    const m=scoutBotMove(s,seat);expect(m).not.toBeNull();s=apply(s,seat,m!);
   }
   expect(s.phase).toBe("over");
  }
 });
 it("不是自己的回合、或已锁定方向时不动",()=>{
  const s=start(3,1,0);
  const m=scoutBotMove(s,1)!;expect(m.type).toBe("LOCK");
  const t=apply(s,1,m);expect(scoutBotMove(t,1)).toBeNull();
 });
});
