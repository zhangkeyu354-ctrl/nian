import assert from "node:assert/strict";
import { test } from "vitest";
import {setup,apply,standardDeck,publicView,ownView,nextRound,validTargets,allowedCards,winThreshold,type Rank} from "../src/engine.ts";
const rand=(max:number)=>max-1;
function fixture(hand:Rank[], others:Rank[], deck:Rank[]=[0,1],reserve:Rank|null=7){
 const g=setup(others.length+1,0,rand);
 g.seats[0].hand=hand;
 others.forEach((r,i)=>g.seats[i+1].hand=[r]);
 g.reserve=reserve;g.deck=deck;return g;
}
test("standard decks, open two-player burns, thresholds",()=>{
 const deck=standardDeck();assert.equal(deck.length,21);
 assert.deepEqual(Array.from({length:10},(_,n)=>deck.filter(c=>c===n).length),[2,6,2,2,2,2,2,1,1,1]);
 for(let n=2;n<=6;n++){const g=setup(n,n-1,rand);assert.equal(g.turn,n-1);assert.equal(g.exposed.length,n===2?3:0);assert.equal(g.deck.length+(g.reserve!==null?1:0)+g.exposed.length+g.seats.flatMap(s=>s.hand).length,21);}
 assert.deepEqual([2,3,4,5,6].map(winThreshold),[6,5,4,3,3]);
});
test("guard cannot name guard; legal hit is public knockout",()=>{
 const g=fixture([1,6],[4,7]);const copy=structuredClone(g);
 assert.throws(()=>apply(g,0,{type:"PLAY",card:1,target:1,guess:1}),/不能猜/);
 assert.deepEqual(g,copy);apply(g,0,{type:"PLAY",card:1,target:1,guess:4});
 assert.equal(g.seats[1].alive,false);assert.deepEqual(g.seats[1].discard,[4]);assert.equal(g.turn,2);
});
test("countess King/Prince is forced but other hand remains hidden",()=>{
 for(const other of [5,7] as Rank[]){const g=fixture([8,other],[6,4]);
 assert.deepEqual(allowedCards(g,0),[8]);assert.throws(()=>apply(g,0,{type:"PLAY",card:other,target:1}),/不能打/);
 apply(g,0,{type:"PLAY",card:8});assert.deepEqual(g.seats[0].hand,[other]);
 const pub=publicView(g);assert(!("hand" in pub.seats[0]));assert(!("deck" in pub));assert(!("reserve" in pub));assert.deepEqual(pub.log.map(x=>x.card),[8]);}
});
test("everyone protected: no-target effects skip; Prince must self",()=>{
 for(const card of [1,2,3,7,5] as Rank[]){const g=fixture([card,9],[6,4]);g.seats[1].protected=true;g.seats[2].protected=true;
 assert.deepEqual(validTargets(g,0,card),card===5?[0]:[]);
 if(card===5){assert.throws(()=>apply(g,0,{type:"PLAY",card}),/目标|对象/);apply(g,0,{type:"PLAY",card,target:0});assert.equal(g.seats[0].alive,false);}
 else {apply(g,0,{type:"PLAY",card});assert.equal(g.log[1]?.kind,"blocked");}
 assert.equal(g.seats[g.turn].protected,false);}
});
test("Handmaid protects until start of her next turn",()=>{
 const g=fixture([4,9],[3,7],[1,2,1,0]);apply(g,0,{type:"PLAY",card:4});assert(g.seats[0].protected);
 apply(g,1,{type:"PLAY",card:3,target:2});assert(!g.seats[1].alive);assert(g.seats[0].protected);
 apply(g,2,{type:"PLAY",card:1});assert(!g.seats[0].protected);
});
test("priest result is private; baron tie private to participants",()=>{
 const p=fixture([2,7],[6,5]);apply(p,0,{type:"PLAY",card:2,target:1});
 assert.deepEqual(ownView(p,0)?.intel.map(x=>x.seen),[6]);
 assert.equal(ownView(p,1)?.intel.length,0);assert.equal(ownView(p,2)?.intel.length,0);
 assert(!JSON.stringify(publicView(p)).includes('"seen"'));
 const g=fixture([3,6],[6,7]);apply(g,0,{type:"PLAY",card:3,target:1});
 assert(g.seats[0].alive&&g.seats[1].alive);assert.equal(ownView(g,1)?.intel[0]?.seen,6);assert.equal(ownView(g,2)?.intel.length,0);
});
test("Prince draws sealed reserve exactly; forced princess no redraw",()=>{
 const p=fixture([5,4],[6],[],7);apply(p,0,{type:"PLAY",card:5,target:1});
 assert.equal(p.reserve,null);assert.deepEqual(p.result?.revealed,[{seat:0,card:4},{seat:1,card:7}]);
 const g=fixture([5,4],[9],[],7);apply(g,0,{type:"PLAY",card:5,target:1});assert.equal(g.seats[1].alive,false);
 assert.equal(g.reserve,7);assert.deepEqual(g.seats[1].hand,[]);assert.deepEqual(g.result?.revealed,[]);
});
test("Chancellor peeks 2, 1, or 0 and bottom order stays private",()=>{
 const g=fixture([6,8],[5,7],[2,4,9]);apply(g,0,{type:"PLAY",card:6});
 assert.equal(g.phase,"chancellor");assert.equal(ownView(g,0)?.hand.length,3);assert.deepEqual(ownView(g,1)?.hand,[5]);
 assert.throws(()=>apply(g,0,{type:"KEEP",keep:8,bottom:[4,7]}),/只能使用/);
 apply(g,0,{type:"KEEP",keep:9,bottom:[4,8]});assert.deepEqual(g.deck,[4,8]);assert.deepEqual(g.seats[0].hand,[9]);
 const h=fixture([6,8],[7],[1]);apply(h,0,{type:"PLAY",card:6});assert.equal(h.seats[0].hand.length,2);apply(h,0,{type:"KEEP",keep:1,bottom:[8]});
 const z=fixture([6,8],[7],[]);apply(z,0,{type:"PLAY",card:6});assert.equal(z.phase,"round-end");
});
test("king swaps without exposing; Princess voluntary play knocks out",()=>{
 const g=fixture([7,6],[5,4]);apply(g,0,{type:"PLAY",card:7,target:1});assert.deepEqual(g.seats[0].hand,[5]);assert(g.seats[1].hand.includes(6));assert(!JSON.stringify(publicView(g)).includes('"hand"'));
 const p=fixture([9,5],[6]);apply(p,0,{type:"PLAY",card:9});assert.deepEqual(p.seats[0].discard,[9,5]);assert.deepEqual(p.result?.roundWinners,[1]);
});
test("latest-version tie: all high hands score, no discard sum",()=>{
 const g=fixture([4,6],[6,3],[]);g.seats[1].discard.push(9);apply(g,0,{type:"PLAY",card:4});
 assert.deepEqual(g.result?.roundWinners,[0,1]);assert.deepEqual(g.seats.map(s=>s.favor),[1,1,0]);const next=nextRound(g,()=>1);
 assert.equal(next.turn,1);assert.equal(next.round,2);assert.deepEqual(next.seats.map(s=>s.favor),[1,1,0]);
});
test("Spy awards once to sole still-active participant and can win together",()=>{
 const g=fixture([0,6],[6,3],[]);g.seats[0].discard=[0];g.seats[2].discard=[0];g.seats[2].alive=false;g.seats[2].hand=[];
 g.seats[0].favor=3;g.seats[1].favor=4;apply(g,0,{type:"PLAY",card:0});assert.equal(g.result?.spyWinner,0);
 assert.deepEqual(g.seats.map(s=>s.favor),[5,5,0]);assert.deepEqual(g.result?.winners,[0,1]);assert.equal(g.phase,"finished");
 const p=fixture([0,6],[6],[]);p.seats[1].discard=[0];apply(p,0,{type:"PLAY",card:0});assert.equal(p.result?.spyWinner,null);
});
test("property: 2–6 players finish repeated randomized games; cards accounted for",()=>{
 let seed=93475;const pick=(m:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%m;};
 for(let n=2;n<=6;n++)for(let tryN=0;tryN<14;tryN++){
  let g=setup(n,pick(n),pick),steps=0;
  while(g.phase!=="finished"&&steps++<500){
    const seat=g.turn;
    if(g.phase==="round-end"){g=nextRound(g,pick);continue;}
    const hand=g.seats[seat].hand;
    if(g.phase==="chancellor"){apply(g,seat,{type:"KEEP",keep:hand[0],bottom:hand.slice(1)});}
    else{const choices=allowedCards(g,seat);const card=choices[pick(choices.length)],ts=validTargets(g,seat,card);
      apply(g,seat,{type:"PLAY",card,target:ts.length?ts[pick(ts.length)]:undefined,guess:card===1&&ts.length?9:undefined});}
    const total=g.deck.length+g.exposed.length+Number(g.reserve!==null)+g.seats.reduce((s,p)=>s+p.hand.length+p.discard.length,0);assert.equal(total,21);
  }
  assert.equal(g.phase,"finished");
 }
});
