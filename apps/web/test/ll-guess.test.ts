import {expect,test} from "vitest";
import {apply,setup} from "../../../packages/love-letter/src/engine.ts";
import {premiumApply,premiumSetup} from "../../../packages/love-letter/src/premium.ts";
import {openGuesses} from "../src/ll/guess.ts";

const rng=(n:number)=>n-1;
test("猜错后号码留在桌上，直到出牌人再次出牌",()=>{
 const g=setup(3,0,rng);g.deck=[2,2,2,2,2];
 g.seats[0].hand=[1,4];g.seats[1].hand=[3];g.seats[2].hand=[4];
 apply(g,0,{type:"PLAY",card:1,target:1,guess:5});
 expect(openGuesses(g.log)).toMatchObject([{seat:0,target:1,guess:5,hit:false,last:true}]);
 g.seats[1].hand=[4,3];apply(g,1,{type:"PLAY",card:4});
 expect(openGuesses(g.log)).toMatchObject([{seat:0,guess:5,last:false}]);
 g.seats[2].hand=[4,3];apply(g,2,{type:"PLAY",card:4});
 g.seats[0].hand=[4,3];apply(g,0,{type:"PLAY",card:4});
 expect(openGuesses(g.log)).toEqual([]);
});
test("猜中会标为猜中",()=>{
 const g=setup(3,0,rng);g.seats[0].hand=[1,4];g.seats[1].hand=[3];
 apply(g,0,{type:"PLAY",card:1,target:1,guess:3});
 expect(openGuesses(g.log)).toMatchObject([{target:1,guess:3,hit:true}]);
});
test("豪华版按点数猜；猜到刺客不算猜中",()=>{
 const g=premiumSetup(5,0,rng);g.seats[0].hand=[1,4];g.seats[1].hand=[10];
 premiumApply(g,0,{type:"PLAY",card:1,target:1,guess:5});
 expect(openGuesses(g.log)).toMatchObject([{guess:5,byNumber:true,hit:false}]);
});
