import {describe,expect,it} from "vitest";
import {apply,nextRound,setup,BIG_ROUNDS,type Game} from "../src/engine.ts";
import {premiumApply,premiumNextRound,premiumSetup} from "../src/premium.ts";
import {loveLetterBotMove,premiumBotMove} from "../src/bot.ts";
const seeded=(seed:number)=>{let r=seed;return (m:number)=>{r=(r*1103515245+12345)%2147483648;return r%m;};};
describe("情书人机",()=>{
 it.each([["modern",[2,4,6]],["classic",[2,3,4]],["big",[5,8]]] as const)("%s 版全由人机打完整局，不出非法牌",(mode,sizes)=>{
  for(const n of sizes)for(let k=0;k<8;k++){
   const rnd=seeded(n*100+k);let g:Game=setup(n,0,rnd,undefined,mode);
   for(let i=0;i<4000&&g.phase!=="finished";i++){
    if(g.phase==="round-end"){const w=g.result!;const tie=mode==="big"&&(g.round===BIG_ROUNDS?w.winners:w.roundWinners.length>1?w.roundWinners:null);g=nextRound(g,rnd,tie?tie[0]:undefined);continue;}
    const m=loveLetterBotMove(g,g.turn,rnd);expect(m).not.toBeNull();apply(g,g.turn,m!);
   }
   expect(g.phase).toBe("finished");
  }
 });
 it("豪华版 2–8 人全由人机打完整局，回应环节也能处理",()=>{
  for(let n=2;n<=8;n++)for(let k=0;k<6;k++){
   const rnd=seeded(n*31+k);let g=premiumSetup(n,0,rnd);
   for(let i=0;i<4000&&g.phase!=="finished";i++){
    if(g.phase==="round-end"){const q=g.result!.playoff??g.result!.roundWinners;g=premiumNextRound(g,rnd,q.length>1?q[0]:undefined);continue;}
    const who=g.reply?.seat??g.turn,m=premiumBotMove(g,who,rnd);expect(m).not.toBeNull();premiumApply(g,who,m!);
   }
   expect(g.phase).toBe("finished");
  }
 });
 it("不主动打出公主；知道对手手牌时用侍卫猜中",()=>{
  const g=setup(3,0,seeded(5));
  g.seats[0].hand=[9,4];
  expect(loveLetterBotMove(g,0,()=>0)).toMatchObject({type:"PLAY",card:4});
  g.seats[0].hand=[1,6];g.seats[2].hand=[7];
  g.seats[0].intel.push({kind:"priest",seat:2,seen:7,event:g.serial});
  expect(loveLetterBotMove(g,0,()=>0)).toMatchObject({type:"PLAY",card:1,target:2,guess:7});
 });
 it("不是自己的回合不出牌",()=>{
  const g=setup(2,0,seeded(9));
  expect(loveLetterBotMove(g,1,()=>0)).toBeNull();
 });
});
