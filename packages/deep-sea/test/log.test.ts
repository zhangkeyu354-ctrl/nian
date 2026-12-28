import {expect,it} from "vitest";
import {collect,deal,deck,move,view} from "../table.ts";
import catalog from "../catalog.json" with { type:"json" };
import missions from "../missions.json" with { type:"json" };
it("records sources independently from playability",()=>{
 expect(new Set(catalog.map(c=>c.id)).size).toBe(96);
 expect(catalog.every(c=>c.difficulty==="CHECK_REQUIRED")).toBe(true);
 expect(missions.filter(m=>m.playable).map(m=>m.id)).toEqual([8,12,32]);
});
it("mission 8 compares all seats after each trick",()=>{
 const t=deal(4,deck,false,8);
 t.trick=[[0,"p9"],[1,"y9"],[2,"b2"],[3,"p2"]];t.turn=0;t.phase="take";collect(t);
 expect(t.phase).toBe("lost");expect(t.nines).toEqual([2,0,0,0]);
});
it("mission 12 restricts leads only",()=>{
 const t=deal(4,deck,false,12);
 expect(move(t,t.turn,"play","s4")).toBe(false);
 t.hands[t.turn]=["p2","s4"];t.trick=[[0,"b1"],[1,"b2"],[2,"b3"],[3,"b4"]];t.phase="take";collect(t);
 expect(t.phase).toBe("lost");
});
it("mission 32 keeps exact and zero unresolved until the last trick",()=>{
 const t=deal(4,deck,false,32);
 for(const id of [80,74,88,85])expect(move(t,t.turn,"accept",String(id))).toBe(true);
 for(const w of [3,1,1,1,2,2,2,2,2,3]){
  t.phase="take";t.trick=[0,1,2,3].map(p=>[p,p===w?"b9":"b"+(p+1)]);t.turn=w;collect(t);
  if(t.history.length<10)expect(view(t,0).status.slice(0,3)).toEqual([0,0,0]);
 }
 expect(t.phase).toBe("won");
});
