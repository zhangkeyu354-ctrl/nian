import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CZ_DEFAULT_TIMING, CZ_TIME_CHOICES, CZ_ROUNDS, type CzLobby, type CzTiming } from "../../../packages/shared/src/cz-protocol.ts";
import { CzRoomStore } from "../src/cz-rooms.ts";
import { czParty } from "../src/party-adapters/cz.ts";
import { newCzRound, timeoutCz, actCz, type CzCard } from "../src/cz-engine.ts";

const card:CzCard={id:"CZ000",center:"山",seats:["峰","坡","洞","火","谷","岩"]};
const draw=()=>card;
const fixture=<T>(cb:(store:CzRoomStore,dir:string)=>T)=>{const dir=mkdtempSync(join(tmpdir(),"cz-timing-"));try{return cb(new CzRoomStore(dir),dir);}finally{rmSync(dir,{recursive:true,force:true});}};
function ordinary(store:CzRoomStore) {
  const room=store.create();
  const tokens=["甲","乙","丙"].map(n=>room.claim(n));
  const seats=tokens.map(t=>room.idByToken(t)!);
  return {room,tokens,seats};
}

describe("猜字解底可选每轮限时",()=>{
  it("旧默认不变，全部座位和旁观者均得到相同设置",()=>fixture(store=>{
    const {room,tokens,seats}=ordinary(store);
    for(const id of [...seats,null])expect(room.snapshot(id).timing).toEqual(CZ_DEFAULT_TIMING);
    room.lobby(tokens[0],{type:"START"},100);
    expect(room.state?.deadline).toBe(90_100);
    expect(room.tick(90_099)).toBe(false);
    expect(room.tick(90_100)).toBe(true);
    expect(room.state?.deadline).toBe(210_100);
  }));
  it.each(CZ_TIME_CHOICES.flatMap(c=>CZ_TIME_CHOICES.map(g=>[c,g] as const)))("服务器逐轮限时：提示 %i / 猜字 %i 秒",(clueSeconds,guessSeconds)=>{
    const timing={clueSeconds,guessSeconds};let now=10;
    let s=newCzRound(card,1,[0,0,0],now,[],timing);
    for(let r=1;r<=CZ_ROUNDS;r++){
      expect(s.round).toBe(r);expect(s.phase).toBe("CLUES");
      expect(s.deadline).toBe(now+clueSeconds*1000);
      expect(s.timing).toEqual(timing);
      timeoutCz(s,s.deadline!-1,draw);expect(s.phase).toBe("CLUES");
      now=s.deadline!;s=timeoutCz(s,now,draw);expect(s.phase).toBe("GUESS");
      expect(s.deadline).toBe(now+guessSeconds*1000);
      timeoutCz(s,s.deadline!-1,draw);expect(s.phase).toBe("GUESS");
      now=s.deadline!;s=timeoutCz(s,now,draw);expect(s.phase).toBe("ROUND_END");
      expect(s.deadline).toBe(now+30_000);now=s.deadline!;
      s=timeoutCz(s,now,draw);
    }
    expect(s.phase).toBe("FINISHED");expect(s.deadline).toBeNull();
  });
  it("全部玩家提前锁定仍立即换阶段，下一阶段用自己的时长",()=>{
    const timing:CzTiming={clueSeconds:180,guessSeconds:60};
    let s=newCzRound(card,1,[0,0,0],10,[],timing);
    for(let seat=0;seat<3;seat++)s=actCz(s,seat,{type:"CLUES",clues:["字","句"],round:1,match:1},20+seat,draw);
    expect(s.phase).toBe("GUESS");expect(s.deadline).toBe(60_022);
    for(let seat=0;seat<3;seat++)s=actCz(s,seat,{type:"GUESS",guess:{letters:[],center:null},round:1,match:1},30+seat,draw);
    expect(s.deadline).toBe(30_032);
    for(let seat=0;seat<3;seat++)s=actCz(s,seat,{type:"CONTINUE",round:1,match:1},40+seat,draw);
    expect(s.round).toBe(2);expect(s.deadline).toBe(180_042);
  });
  it("仅房主、仅候场或结算可改；非法值不会改动任何状态",()=>fixture(store=>{
    const {room,tokens,seats}=ordinary(store);
    const timing:CzTiming={clueSeconds:180,guessSeconds:90};
    const action:CzLobby={type:"SET_TIMING",timing};
    const before=JSON.stringify(room.file);
    expect(()=>room.lobby(tokens[1],action)).toThrow(/房主/);
    expect(()=>room.lobby("forged",action)).toThrow(/房主/);
    for(const bad of [undefined,null,{},[],{clueSeconds:60},{clueSeconds:60,guessSeconds:30},{clueSeconds:"60",guessSeconds:90},{clueSeconds:180,guessSeconds:Infinity},{clueSeconds:90,guessSeconds:120.5}]){
      expect(()=>room.lobby(tokens[0],{type:"SET_TIMING",timing:bad} as CzLobby)).toThrow(/时间/);
      expect(JSON.stringify(room.file)).toBe(before);
    }
    room.lobby(tokens[0],action);
    for(const id of seats)expect(room.snapshot(id).timing).toEqual(timing);
    room.lobby(tokens[0],{type:"START"},100);
    expect(room.state?.deadline).toBe(180_100);
    expect(()=>room.lobby(tokens[0],{type:"SET_TIMING",timing:{clueSeconds:60,guessSeconds:60}})).toThrow(/已开始/);
    expect(room.state?.deadline).toBe(180_100);
    for(let i=0;i<CZ_ROUNDS*3;i++)room.tick(room.state!.deadline!);
    expect(room.state?.phase).toBe("FINISHED");
    room.lobby(tokens[0],{type:"SET_TIMING",timing:{clueSeconds:60,guessSeconds:180}});
    expect(room.state?.timing).toEqual(timing);
    room.lobby(tokens[0],{type:"START"},1000);
    expect(room.state?.deadline).toBe(61_000);expect(room.state?.timing).toEqual({clueSeconds:60,guessSeconds:180});
  }));
  it("候场和局中存盘重载保留配置、原座位和绝对截止时间",()=>fixture((store,dir)=>{
    const {room,tokens,seats}=ordinary(store);
    const timing:CzTiming={clueSeconds:120,guessSeconds:180};
    room.lobby(tokens[0],{type:"SET_TIMING",timing});store.save(room);
    let restored=new CzRoomStore(dir).rooms.get(room.code)!;
    expect(restored.snapshot(restored.idByToken(tokens[1])).timing).toEqual(timing);
    expect(restored.idByToken(tokens[1])).toBe(seats[1]);
    restored.lobby(tokens[0],{type:"START"},100);store.save(restored);
    restored=new CzRoomStore(dir).rooms.get(room.code)!;
    expect(restored.snapshot(restored.idByToken(tokens[0]),890).view?.deadline).toBe(120_100);
    restored.tick(120_100);
    expect(restored.state?.deadline).toBe(300_100);
  }));
  it("无新字段的旧候场与旧活动对局可读，绝不重置旧 deadline",()=>fixture((store,dir)=>{
    const {room,tokens,seats}=ordinary(store);
    store.save(room);
    const path=join(dir,room.code+".json");
    const oldLobby=JSON.parse(readFileSync(path,"utf8"));delete oldLobby.timing;
    writeFileSync(path,JSON.stringify(oldLobby));
    const recovered=new CzRoomStore(dir).rooms.get(room.code)!;
    expect(recovered.snapshot(seats[1]).timing).toEqual(CZ_DEFAULT_TIMING);
    recovered.lobby(tokens[0],{type:"START"},100);store.save(recovered);
    const oldState=JSON.parse(readFileSync(path,"utf8"));delete oldState.timing;delete oldState.state.timing;
    writeFileSync(path,JSON.stringify(oldState));
    const active=new CzRoomStore(dir).rooms.get(room.code)!;
    expect(active.idByToken(tokens[1])).toBe(seats[1]);
    expect(active.snapshot(seats[1],10_100).view?.deadline).toBe(90_100);
    expect(active.tick(90_099)).toBe(false);active.tick(90_100);expect(active.state?.deadline).toBe(210_100);
    active.tick(210_100);active.tick(240_100);
    expect(active.state?.deadline).toBe(330_100);
  }));
  it("派对候场（文字/语音共用）：同步新房主和重局设置",()=>fixture(store=>{
    const a=czParty(store), members=[{name:"东"},{name:"西"},{name:"南"}];
    const entry=a.start(members,{addBots:0,short:true,hostIndex:1});
    const r=store.rooms.get(entry.code)!;
    const timing:CzTiming={clueSeconds:180,guessSeconds:180};
    expect(()=>r.lobby(entry.seats[0].token,{type:"SET_TIMING",timing})).toThrow(/房主/);
    r.lobby(entry.seats[1].token,{type:"SET_TIMING",timing});
    expect(a.replaySettings?.(entry.code)).toEqual(timing);
    a.syncWaitingHost?.(entry.code,{game:"cz",code:entry.code,...entry.seats[2]});
    expect(()=>r.lobby(entry.seats[1].token,{type:"SET_TIMING",timing})).toThrow(/房主/);
    r.lobby(entry.seats[2].token,{type:"START"},1000);
    expect(r.state?.deadline).toBe(181_000);
    const next=a.start(members,{addBots:0,short:true,hostIndex:2,settings:a.replaySettings?.(entry.code)});
    expect(store.rooms.get(next.code)?.snapshot(next.seats[0].playerId).timing).toEqual(timing);
  }));
});
