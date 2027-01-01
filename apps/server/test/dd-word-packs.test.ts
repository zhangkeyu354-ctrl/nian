import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DDRoom } from "../src/dd-rooms.ts";
import { wordPackCardIds } from "../../../packages/doodle-dash/src/index.ts";
import type { DDAction } from "../../../packages/shared/src/dd-protocol.ts";
describe("秒懂房间主题选项",()=>{
  it("房主选词库、同步玩家、重启保留、开局锁定设置",()=>{
    const dir=mkdtempSync(join(tmpdir(),"dd-packs-"));
    try {
      const room=DDRoom.create("ABCD",dir,{allowFixedSeed:true});
      const a=room.claim("甲"),b=room.claim("乙");
      const act=(token:string,c:DDAction)=>room.action(token,room.file.version,(room.file.seq[room.me(token)!.id]??0)+1,c);
      expect(room.snapshot(a.token).wordPack).toBe("classic");
      act(a.token,{type:"SET_SETTINGS",count:3,wordPack:"sayings"});
      expect(room.snapshot(b.token).wordPack).toBe("sayings");
      expect(()=>act(b.token,{type:"SET_SETTINGS",wordPack:"slang"})).toThrow();
      expect(()=>act(a.token,{type:"SET_SETTINGS",wordPack:"bad" as never})).toThrow("无效的词库");
      act(a.token,{type:"ADD_BOT"});
      act(a.token,{type:"READY"});
      act(b.token,{type:"READY"});
      act(a.token,{type:"START",seed:99});
      expect(room.file.state!.deck.every(id=>wordPackCardIds("sayings").includes(id))).toBe(true);
      expect(()=>act(a.token,{type:"SET_SETTINGS",wordPack:"slang"})).toThrow();
      const restored=new DDRoom(JSON.parse(readFileSync(join(dir,"ABCD.json"),"utf8")),dir);
      expect(restored.snapshot(b.token).wordPack).toBe("sayings");
      expect(restored.file.state!.deck).toEqual(room.file.state!.deck);
    } finally { rmSync(dir,{recursive:true,force:true}); }
  });
});

