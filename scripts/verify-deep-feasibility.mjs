// Exact-head deterministic stress on public task data, independent from live rooms.
import assert from "node:assert/strict";
import { draw, difficulty, proveAssignment, rule } from "../packages/deep-sea/missions.ts";
const rng = seed => k => (seed=(Math.imul(seed,1664525)+1013904223)>>>0)%k;
const times=[],fallbackTimes=[];let cases=0,unknown=0,maxTaskCount=0;
for(const n of [3,4,5])for(let mission=1;mission<=32;mission++)for(let seed=0;seed<=100;seed++){
  const timed=seed%2===0,start=performance.now(),ids=draw(mission,n,seed?rng(seed):()=>0,timed);
  const ms=performance.now()-start;(seed?times:fallbackTimes).push(ms);cases++;
  const r=rule(mission,timed),allocation=r.alloc==="ask"&&r.need===1?"one":r.alloc;
  assert.equal(new Set(ids).size,ids.length);
  assert(ids.every(id=>Number.isInteger(id)&&id>=1&&id<=96));
  if(mission===32)assert.deepEqual(ids,[74,88,85,80]);else assert.equal(ids.reduce((a,id)=>a+difficulty(id,n),0),r.level);
  const proof=proveAssignment(ids,n,allocation);assert.notEqual(proof,"impossible");if(proof==="unknown")unknown++;
  maxTaskCount=Math.max(maxTaskCount,ids.length);
}
const summary=a=>{a.sort((x,y)=>x-y);return {n:a.length,p50_ms:a[Math.floor(a.length*.50)],p95_ms:a[Math.floor(a.length*.95)],p99_ms:a[Math.floor(a.length*.99)],max_ms:a.at(-1)}};
console.log("DS_FEASIBILITY_STRESS_PASS",JSON.stringify({cases,unknown,maxTaskCount,normal:summary(times),degenerate:summary(fallbackTimes)}));
