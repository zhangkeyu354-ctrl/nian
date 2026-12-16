import {test} from "vitest";
import assert from "node:assert/strict";
import {apply,cardCounts,deckFor,nextRound,publicView,setup,valueFor,winThreshold} from "../src/engine.ts";
const random=(n:number)=>n-1;
test("modern/official Z-Man Classic and Pegasus Big exact role totals",()=>{
 assert.deepEqual(cardCounts("modern",2),[2,6,2,2,2,2,2,1,1,1]);
 assert.deepEqual(cardCounts("classic",2),[0,5,2,2,2,2,0,1,1,1]);
 for(const [n,q] of [[5,20],[6,24],[7,28],[8,30]])assert.equal(deckFor("big",n).length,q);
 assert.equal(valueFor(9,"big"),8);assert.equal(valueFor(9,"classic"),9);
 assert.equal(winThreshold(2),6);assert.throws(()=>setup(5,0,random,undefined,"classic"),/2–4/);assert.throws(()=>setup(4,0,random,undefined,"big"),/5–8/);
});
test("classic cannot guess removed roles; tied hands share affection, not old discard comparison",()=>{
 let g=setup(2,0,random,undefined,"classic");assert.equal(publicView(g).mode,"classic");
 g.seats[0].hand=[1,5];g.seats[1].hand=[2];
 assert.throws(()=>apply(g,0,{type:"PLAY",card:1,target:1,guess:6}),/不能猜/);
 g=setup(2,0,random,undefined,"classic");g.deck=[];g.seats[0].hand=[4,7];g.seats[1].hand=[7];g.seats[1].discard=[9];
 apply(g,0,{type:"PLAY",card:4});assert.deepEqual(g.result?.roundWinners,[0,1]);
});
test("Pegasus waits for fixed eighth round and requires explicit historical tie pick",()=>{
 const g=setup(6,0,random,undefined,"big");g.round=7;g.deck=[];g.seats[0].hand=[4,9];
 g.seats[0].favor=7;
 apply(g,0,{type:"PLAY",card:4});assert.equal(g.phase,"round-end");assert.deepEqual(g.result?.winners,[]);
 const last=nextRound(g,random);assert.equal(last.round,8);
 last.deck=[];last.seats[last.turn].hand=[4,9];last.seats[1].hand=[9];last.seats[1].favor=8;
 apply(last,last.turn,{type:"PLAY",card:4});assert.equal(last.phase,"round-end");
 assert.deepEqual(last.result?.winners,[0,1]);assert.throws(()=>nextRound(last,random,2),/最年轻/);
 const outcome=nextRound(last,random,1);assert.equal(outcome.phase,"finished");assert.equal(outcome.round,8);assert.deepEqual(outcome.result?.winners,[1]);
});
