import { demoMenu,RETAIL_TOTAL } from "../packages/coffee/src/menu.ts";
import { grid,ingredients,setup,preview,count } from "../packages/coffee/src/engine.ts";
import assert from "node:assert/strict";
assert.equal(demoMenu.reduce((n,r)=>n+r.copies,0),RETAIL_TOTAL);
assert.equal(demoMenu.filter(r=>r.feature).reduce((n,r)=>n+r.copies,0),30);
assert.equal(new Set(demoMenu.map(r=>r.name)).size,demoMenu.length);
assert.equal(demoMenu.filter(r=>r.easy).reduce((n,r)=>n+r.copies,0),4);
const map=Object.fromEntries(ingredients.map(k=>[k,0]));
const lengths:Record<number,number>={};
for(const r of demoMenu){
 assert.ok(r.name.trim());
 assert.ok(r.copies>=1&&Number.isInteger(r.copies));
 let total=0;
 for(const [k,n] of Object.entries(r.needs)){
   assert.ok(ingredients.some(x=>x===k)&&Number.isInteger(n)&&n>0&&n<=3);
   map[k as keyof typeof map]+=n*r.copies;total+=n;
 }
 assert.ok(total>=1&&total<=4);lengths[total]=(lengths[total]??0)+r.copies;
}
for(const k of ingredients)assert.ok(map[k]>0&&grid.includes(k));
const results=[];
for(const n of [2,3,4]){
 let easy=0,normal=0;
 for(const fair of [true,false])for(let i=1;i<=500;i++){
   let x=i*5431;const pick=(k:number)=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x%k;};
   const s=setup(n,fair,pick),p=s.seats[0];s.turn=0;
   // Explore legal start cell + up to 3 moves with one token taken at placement.
   // Other pawn occupancies not modeled; this metric is an optimistic ceiling, not balance evidence.
   let reached=false;
   for(let start=0;start<16&&!reached;start++){
     p.pawns=[start];const work:number[][]=[[]];
     while(work.length&&!reached){
       const path=work.pop()!;
       if(path.length>=1){
         const {tray}=preview(s,0,path);
         reached=p.orders.flat().some(o=>ingredients.every(k=>count(o.needs,k)<=count(tray,k)+(k===grid[start]?1:0)));
       }
       if(path.length<3)for(let nxt=0;nxt<16;nxt++){
         const c=path.at(-1)??start;
         if(Math.abs(c%4-nxt%4)+Math.abs(Math.floor(c/4)-Math.floor(nxt/4))===1)work.push([...path,nxt]);
       }
     }
   }
   if(reached){if(fair)easy++;else normal++;}
 }
 results.push({players:n,normalFirstHandCeiling:normal+"/500",fairFirstHandCeiling:easy+"/500"});
}
console.log(JSON.stringify({retailRecipesFromTTS:true,espressoFrom:"official rulebook p7",recipes:demoMenu.length,total:RETAIL_TOTAL,copiesBySize:lengths,weightedIngredients:map,results},null,2));
