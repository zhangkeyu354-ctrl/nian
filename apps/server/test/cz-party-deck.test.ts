import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe,expect,it } from "vitest";
import { CzRoomStore } from "../src/cz-rooms.ts";
import { czParty } from "../src/party-adapters/cz.ts";
describe("猜字解底派对题库延续",()=>{
  it("同一派对跨 40 个子房与服务器恢复不重复，耗尽后开始新轮换",()=>{
    const dir=mkdtempSync(join(tmpdir(),"cz-party-deck-"));
    try{
      const scope="1".repeat(32), people=Array.from({length:5},(_,n)=>({name:"玩家"+n}));
      let store=new CzRoomStore(dir);
      const ids:string[]=[];
      for(let match=0;match<41;match++){
        if(match===17)store=new CzRoomStore(dir);
        const handle=czParty(store).start(people,{addBots:0,short:true,deckScope:scope});
        const r=store.rooms.get(handle.code)!;
        const host=handle.seats[0].token;
        expect(r.file.deckScope).toBe(scope);
        r.lobby(host,{type:"START"},0);
        for(let round=1;round<=5;round++){
          ids.push(r.state!.card.id);
          expect(r.tick(r.state!.deadline!)).toBe(true);
          expect(r.tick(r.state!.deadline!)).toBe(true);
          expect(r.tick(r.state!.deadline!)).toBe(true);
        }
        store.save(r);
        expect(czParty(store).result(r.code)?.finished).toBe(true);
      }
      expect(new Set(ids.slice(0,200)).size).toBe(200);
      expect(ids[200]).not.toBe(ids[199]);
      expect(new Set(ids.slice(200)).size).toBe(5);
    }finally{rmSync(dir,{recursive:true,force:true});}
  });
});
