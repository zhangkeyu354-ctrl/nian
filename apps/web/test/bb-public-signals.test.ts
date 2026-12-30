import { describe, expect, it } from "vitest";
import { publicSignals } from "../src/bb/signals.ts";
import type { Ev, View } from "../../../packages/bomb-busters/src/engine.ts";
const context=(events:Ev[])=>({events,players:[{stands:[0,1]},{stands:[2,3]}],stands:[]}) as unknown as View;
const radar={n:2,t:"radar",p:0,v:5,scope:"seat",yes:[true,false]} as Ev;
const use={n:3,t:"use",p:0,id:"4"} as Ev;
const hint={n:4,t:"hint",p:0,id:42,why:"gear",tag:{k:"n",v:8}} as Ev;
describe("公开动作标识",()=>{
 it("雷达扫描后非剪线动作和剪错均不清除，任意真实剪线立即清除",()=>{
   const events=[radar,{n:3,t:"turn",p:1},{n:4,t:"miss",p:1,said:5},{n:5,t:"dial",p:1,left:2},{n:6,t:"cut",p:1,wires:[]}];
   expect(publicSignals(context(events)).radar).toEqual({seq:2,by:0,value:5,yes:[true,false]});
   expect(publicSignals(context([...events,{n:7,t:"cut",p:0,wires:[{id:10}]}])).radar).toBeNull();
 });
 it("居中显示的结果和重连一致；新关卡清除旧局结果",()=>{
   expect(publicSignals(context([radar,{n:6,t:"radar",p:1,v:2,scope:"seat",yes:[false,true]}])).radar).toMatchObject({value:2,by:1,yes:[false,true]});
   expect(publicSignals(context([radar,{n:8,t:"deal",p:0}])).radar).toBeNull();
 });
 it("只标识真正的便利贴事件，并区分口头提示",()=>{
   expect(publicSignals(context([use,hint])).post).toEqual([{seq:4,by:0,id:42,spoken:false}]);
   expect(publicSignals(context([use,{...hint,said:true}])).post[0].spoken).toBe(true);
   expect(publicSignals(context([{...use,id:"2-2"},hint])).post).toEqual([]);
   expect(publicSignals(context([use,hint,{n:5,t:"cut",p:0,wires:[{id:1}]}])).post).toEqual([]);
 });
});
