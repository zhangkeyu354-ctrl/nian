import {test} from "vitest";
import assert from "node:assert/strict";
import {premiumApply,premiumCount,premiumIds,premiumNextRound,premiumOwnView,premiumPublicView,premiumSetup,premiumThreshold,type PCard,type PremiumGame} from "../src/premium.ts";
const random=(n:number)=>n-1;
function fixture(h:PCard[][],deck:PCard[]=[1,2,4,5,7]):PremiumGame {
 const g=premiumSetup(h.length,0,random);
 h.forEach((cards,i)=>{g.seats[i].hand=[...cards];g.seats[i].discard=[];});
 g.deck=[...deck];return g;
}
const five=(own:PCard[],other:PCard=4,deck?:PCard[])=>fixture([own,[other],[2],[3],[7]],deck);
const play=(g:PremiumGame,card:PCard,target?:number,guess?:number)=>premiumApply(g,g.turn,{type:"PLAY",card,target,guess});
test("small16/large32 families and exact thresholds; unplayed hands private",()=>{
 for(let n=2;n<=8;n++){
  const g=premiumSetup(n,n-1,random),p=premiumPublicView(g);
  assert.equal(p.deckCount+1+p.exposed.length+g.seats.flatMap(x=>x.hand).length,n<=4?16:32);
  assert.equal(p.exposed.length,n===2?3:0);
  assert.equal(premiumThreshold(n),[0,0,7,5,4,4,4,4,4][n]);
  assert.equal(premiumIds.reduce((a,c)=>a+premiumCount(c,n),0),n<=4?16:32);
  assert(!("deck" in p)&&!("reserve" in p));assert(p.seats.every(x=>!("hand" in x)&&!("intel" in x)));
  assert.equal(premiumOwnView(g,n),null);
 }
 assert.throws(()=>premiumSetup(9,0,random),/2至8/);
});
test("guard guesses the printed number, covering both handmaid and sycophant; 1 forbidden",()=>{
 for(const role of [4,14] as const){
  const g=five([1,5],role),before=structuredClone(g);
  assert.throws(()=>play(g,1,1,1),/点数/);assert.deepEqual(g,before);
  play(g,1,1,4);assert(!g.seats[1].alive);assert.equal(g.log[0].guessNumber,true);
 }
});
test("assassin publicly counters even guess 0 and secretly redraws the reserve",()=>{
 const g=five([1,2],10,[]);g.reserve=8;
 play(g,1,1,0);assert(!g.seats[0].alive);assert(g.seats[1].alive);
 assert.deepEqual(g.seats[1].discard,[10]);assert.deepEqual(g.seats[1].hand,[8]);assert(g.log.some(e=>e.reason==="assassin"));
 assert.equal(g.reserve,null);
});
test("protection and targeted forced effect never fall through to another player",()=>{
 const g=five([1,5],4);g.seats[1].protected=true;g.forced=1;
 assert.deepEqual(premiumOwnView(g,0)?.choices.find(c=>c.card===1)?.targets,[]);
 assert.throws(()=>play(g,1,2,4),/目标/);play(g,1);assert(g.seats[1].alive);assert.equal(g.forced,null);
});
test("a Sycophant applies to the next played card and remains mandatory in a multi-target action",()=>{
 const g=five([14,4],12,[4,5]);play(g,14,2);assert.equal(g.forced,2);
 assert.throws(()=>premiumApply(g,1,{type:"PLAY",card:12,targets:[0,1]}),/目标/);
 premiumApply(g,1,{type:"PLAY",card:12,targets:[1,2]});
 assert.equal(g.forced,null);assert.equal(g.phase,"reply");
});
test("cardinal exchanges exactly two players; only actor gets choice and notes",()=>{
 const g=five([12,5]);assert.throws(()=>premiumApply(g,0,{type:"PLAY",card:12,targets:[1,1]}),/目标/);
 premiumApply(g,0,{type:"PLAY",card:12,targets:[1,2]});assert.deepEqual(g.seats[1].hand,[2]);assert.deepEqual(g.seats[2].hand,[4]);
 assert.equal(premiumOwnView(g,2)?.reply,null);assert(!("targets" in premiumPublicView(g).reply!));
 assert.throws(()=>premiumApply(g,2,{type:"PREMIUM_REPLY",choice:"view",target:1}),/不是/);
 premiumApply(g,0,{type:"PREMIUM_REPLY",choice:"view",target:2});
 assert.equal(g.seats[0].intel[0]?.seen,4);assert.equal(g.seats[1].intel.length,0);
});
test("baroness can read one or two private hands only",()=>{
 for (const list of [[1],[1,2]]) {
  const g=five([13,5]);premiumApply(g,0,{type:"PLAY",card:13,targets:list});
  assert.deepEqual(g.seats[0].intel.map(x=>x.seat),list);
  assert(g.seats.slice(1).every(p=>!p.intel.length));assert(!JSON.stringify(premiumPublicView(g)).includes("seen"));
 }
});
test("normal Baron lower loses; Dowager reverses and ties keep both",()=>{
 const win=five([17,9],4);play(win,17,1);assert(!win.seats[0].alive);assert(win.seats[1].alive);
 const tie=five([17,14],4);play(tie,17,1);assert(tie.seats[0].alive&&tie.seats[1].alive);
 const normal=five([3,9],4);play(normal,3,1);assert(normal.seats[0].alive&&!normal.seats[1].alive);
});
test("countess requires only king or prince, not same-point premium roles",()=>{
 for(const c of [5,7] as const){const g=five([8,c]);assert.deepEqual(premiumOwnView(g,0)?.choices.map(o=>o.card),[8]);}
 for(const c of [15,16,17] as const){const g=five([8,c]);assert.deepEqual(premiumOwnView(g,0)?.choices.map(o=>o.card),[8,c]);}
});
test("bishop immediately ends at threshold, otherwise target may keep or discard, including Princess",()=>{
 let g=five([18,2],9);g.seats[0].favor=3;
 play(g,18,1,8);assert.equal(g.phase,"finished");assert.equal(g.result?.reason,"bonus");assert.equal(g.reply,null);
 g=five([18,2],9);
 play(g,18,1,8);assert.equal(g.phase,"reply");
 assert.equal(premiumPublicView(g).turn,1);assert.equal(premiumOwnView(g,0)?.reply,null);
 premiumApply(g,1,{type:"PREMIUM_REPLY",choice:"replace"});assert(!g.seats[1].alive);
 const keep=five([18,2],4);play(keep,18,1,4);premiumApply(keep,1,{type:"PREMIUM_REPLY",choice:"keep"});assert.equal(keep.seats[1].hand[0],4);
});
test("bishop does not activate a guess's Assassin retaliation",()=>{
 const g=five([18,2],10);
 play(g,18,1,0);assert.equal(g.phase,"reply");assert(g.seats[0].alive&&g.seats[1].alive);
});
test("plain Princess beats Bishop; double Count on a rank 7 beats Princess",()=>{
 let g=fixture([[4,18],[9],[2],[3],[7]],[]);
 play(g,4);assert.deepEqual(g.result?.roundWinners,[1]);let revealed=g.result?.revealed;assert.equal(revealed?.[0].value,9);
 g=fixture([[4,17],[9],[2],[3],[7]],[]);
 g.seats[0].discard=[15,15];play(g,4);assert.deepEqual(g.result?.roundWinners,[0]);
});
test("Bishop stays 9 without Princess, including a challenge from a 7 with one Count",()=>{
 const g=fixture([[4,18],[8],[2],[3],[7]],[]);g.seats[1].discard=[15];play(g,4);
 assert.deepEqual(g.result?.roundWinners,[0]);assert.equal(g.result?.revealed[0].value,9);assert.equal(g.result?.revealed[1].value,8);
});
test("Princess excludes Bishop even with one or two Count boosts, and three-way ruling never depends on seats",()=>{
 for(const counts of [1,2]){
  const g=fixture([[4,18],[9],[2],[3],[7]],[]);g.seats[0].discard=Array(counts).fill(15);play(g,4);
  assert.deepEqual(g.result?.roundWinners,[1]);assert.equal(g.result?.revealed[0].value,9+counts);
 }
 for(const order of [[9,18,8],[9,8,18],[18,8,9],[18,9,8],[8,9,18],[8,18,9]] as PCard[][]){
  const g=fixture([[4,order[0]],[order[1]],[order[2]],[2],[3]],[]);
  const boosted=order.indexOf(8);g.seats[boosted].discard=[15,15];play(g,4);
  assert.deepEqual(g.result?.roundWinners,[boosted]);
 }
});
test("Bishop versus Princess uses printed 9 and 8 in Baron and Dowager during the turn",()=>{
 const baron=five([3,18],9);play(baron,3,1);assert(baron.seats[0].alive&&!baron.seats[1].alive);
 const dowager=five([17,18],9);play(dowager,17,1);assert(!dowager.seats[0].alive&&dowager.seats[1].alive);
});
test("AEG discard-value tiebreak applies even to small classic deck",()=>{
 const g=fixture([[4,7],[7]],[]);g.seats[1].discard=[8];play(g,4);assert.deepEqual(g.result?.roundWinners,[1]);
});
test("Constable and survivor can gain in one event, producing a finalists-only playoff",()=>{
 const g=five([1,3],4,[1,2,3]);g.seats[1].discard=[16];g.seats[0].favor=g.seats[1].favor=3;
 for(let i=2;i<5;i++){g.seats[i].alive=false;g.seats[i].hand=[];}
 play(g,1,1,4);assert.deepEqual(g.seats.map(x=>x.favor),[4,4,0,0,0]);assert.equal(g.phase,"round-end");assert.deepEqual(g.result?.playoff,[0,1]);
 const t=premiumNextRound(g,random,1);assert.deepEqual(t.finalists,[0,1]);assert.equal(t.turn,1);assert.equal(t.seats[2].hand.length,0);assert.equal(premiumOwnView(t,2)?.choices.length,0);
});
test("Jester may gain after being knocked out; Constable in eliminated hand alone cannot award",()=>{
 const g=fixture([[4,5],[9],[16],[3],[7]],[]);g.bet={owner:2,target:1};g.seats[2].alive=false;g.seats[2].hand=[];
 play(g,4);assert.equal(g.seats[2].favor,1);assert(g.log.some(e=>e.kind==="favor"&&e.card===11));
 const no=five([1,5],16);play(no,1,1,6);assert.equal(no.seats[1].favor,0);
});
test("complete 2–8 player premium games with legal randomized actions",()=>{
 for(let n=2;n<=8;n++)for(let seed=1;seed<=17;seed++){
  let rng=seed*31+n,steps=0;
  const pick=(max:number)=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng%max;};
  let g=premiumSetup(n,pick(n),pick);
  while(g.phase!=="finished"&&steps++<1100){
   if(g.phase==="round-end"){
    const q=g.result!.playoff??g.result!.roundWinners;
    g=premiumNextRound(g,pick,q.length>1?q[0]:undefined);continue;
   }
   if(g.phase==="reply"){const p=g.reply!;premiumApply(g,p.seat,{type:"PREMIUM_REPLY",choice:p.kind==="bishop"?pick(2)?"replace":"keep":"skip"});continue;}
   const p=premiumOwnView(g,g.turn)!,a=p.choices[pick(p.choices.length)];assert(a);
   const targets=a.must===undefined?[]:[a.must];
   while(targets.length<a.min)targets.push(a.targets.find(i=>!targets.includes(i))!);
   premiumApply(g,g.turn,{type:"PLAY",card:a.card,targets,guess:a.guess?a.guesses[pick(a.guesses.length)]:undefined});
  }
  assert.equal(g.phase,"finished",n+"/"+seed);assert.equal(g.result?.winners.length,1);
 }
});
