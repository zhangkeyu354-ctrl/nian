import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { scoutOfflineMove } from "../src/scout-offline.ts";
import { ScoutRoom } from "../src/scout-rooms.ts";
import { apply, shows, start, type Match } from "../../../packages/scout/src/index.ts";

const dirs:string[]=[];
afterEach(()=>{
 vi.useRealTimers();
 for(const p of dirs.splice(0))rmSync(p,{force:true,recursive:true});
});
const setup=(n=2,party=false)=>{
 const dir=mkdtempSync(join(tmpdir(),"scout-tested-"));dirs.push(dir);
 const room=ScoutRoom.create("QRST",dir,party);
 const players=Array.from({length:n},(_,i)=>room.claim("测试"+i));
 room.file.gameEpoch=1;
 for(let i=0;i<n;i++)room.connections.set(players[i]!.playerId,1);
 return {room,players};
};
const playing=(n=2,seed=11)=>Array.from({length:n},(_,i)=>i).reduce((s,i)=>apply(s,i,{type:"LOCK",flip:false}),start(n,seed));
const waiting=(r:ScoutRoom)=>r.snap().waits;
function setTime(t:number){vi.setSystemTime(new Date(t));return t}

describe("马戏星探：断线90秒房规",()=>{
 it("在线永不代打；轮到已离线席才重起90秒，边界不提前",()=>{
  vi.useFakeTimers();setTime(0);const {room,players}=setup();
  room.file.state=playing();
  room.connections.delete(players[1]!.playerId);
  room.syncWaits();
  expect(waiting(room)).toEqual([]);
  expect(room.tickOffline(setTime(440_000))).toBe(false);
  room.action(room.me(players[0]!.token)!,1,room.file.version,1,1,{type:"SHOW",from:0,to:0});
  room.syncWaits();
  expect(waiting(room)).toEqual([{seat:1,mode:"play",deadline:530_000}]);
  expect(room.tickOffline(setTime(529_999))).toBe(false);
  expect(room.tickOffline(setTime(530_000))).toBe(true);
  expect(room.snap().automatic?.seat).toBe(1);
  expect(room.tickOffline(530_000)).toBe(false);
  expect(room.file.seq[players[1]!.playerId]).toBe(0); // 服务器代操作不是本人请求的回执
 });
 it("临界重连取消；合法点击一次，旧计时不再进到下一家",()=>{
  vi.useFakeTimers();setTime(0);const {room,players}=setup();
  room.file.state=playing();room.connections.delete(players[0]!.playerId);room.syncWaits();
  expect(waiting(room)[0]?.deadline).toBe(90_000);
  setTime(89_999);room.connections.set(players[0]!.playerId,1);room.syncWaits();
  expect(waiting(room)).toEqual([]);
  const rev=room.file.state.revision;
  room.action(room.me(players[0]!.token)!,1,room.file.version,1,1,{type:"SHOW",from:0,to:0});
  expect(room.tickOffline(setTime(90_000))).toBe(false);
  expect(room.file.state.revision).toBe(rev+1);
  expect(room.snap().automatic).toBeNull();
 });
 it("双人代挖还是同一席，但重新等完整90秒",()=>{
  vi.useFakeTimers();setTime(0);const {room,players}=setup();
  let position:Match|undefined;
  for(let seed=1;!position&&seed<45;seed++){
   const s=playing(2,seed);
   for(const [from,to] of shows(s.hands[0]!,[])){
    const current=apply(s,0,{type:"SHOW",from,to});
    if(!shows(current.hands[1]!,current.stage).length){position=current;break}
   }
  }
  expect(position).toBeDefined();room.file.state=position!;
  room.connections.delete(players[1]!.playerId);room.syncWaits();
  expect(room.tickOffline(setTime(90_000))).toBe(true);
  expect(room.file.state.active).toBe(1);
  expect(room.snap().automatic?.kind).toBe("SCOUT");
  expect(waiting(room)[0]?.deadline).toBe(180_000);
  expect(room.tickOffline(setTime(179_999))).toBe(false);
  expect(room.tickOffline(setTime(180_000))).toBe(true);
 });
 it("选向按席催等，不因其他席锁定重计；全员离线暂停，回桌后新计",()=>{
  vi.useFakeTimers();setTime(0);const {room,players}=setup(3);
  room.file.state=start(3,13);
  room.connections.delete(players[1]!.playerId);room.syncWaits();
  const first=waiting(room)[0]!.deadline;
  setTime(12_000);room.connections.delete(players[2]!.playerId);room.syncWaits();
  expect(waiting(room).map(x=>x.deadline)).toEqual([first,102_000]);
  setTime(20_000);room.action(room.me(players[0]!.token)!,1,room.file.version,1,1,{type:"LOCK",flip:false});room.syncWaits();
  expect(waiting(room).map(x=>x.deadline)).toEqual([90_000,102_000]);
  setTime(80_000);room.connections.clear();room.syncWaits();
  expect(room.tickOffline(setTime(200_000))).toBe(false);
  expect(waiting(room)).toEqual([]);
  room.connections.set(players[0]!.playerId,1);room.syncWaits();
  expect(waiting(room).map(x=>x.deadline)).toEqual([290_000,290_000]);
  expect(room.tickOffline(setTime(289_999))).toBe(false);
  expect(room.tickOffline(setTime(290_000))).toBe(true);
  expect(room.file.state.ready).toEqual([true,true,true]);
  expect(room.file.state.phase).toBe("play");
 });
});

function finished():Match{
 let s=playing();
 for(let i=0;i<280;i++){
  if(s.phase==="over")return s;
  if(s.phase==="score")s=apply(s,0,{type:"NEXT"});
  else if(s.phase==="orient")for(const seat of [0,1])s=apply(s,seat,{type:"LOCK",flip:false});
  else{
   const action=scoutOfflineMove(s,{key:"fixture",seat:s.active,mode:"play",deadline:0});
   if(!action)throw Error("fixture has no legal move");
   s=apply(s,s.active,action);
  }
 }
 throw Error("fixture did not finish");
}

describe("马戏星探：房主管理与恢复权限",()=>{
 it("普通房转让不换座/私牌，比赛中拒绝移出",()=>{
  const {room,players}=setup(3);room.file.state=playing(3);
  const before=structuredClone(room.file.state.hands);
  const ids=room.file.players.map(x=>x.id);
  const first=room.me(players[0]!.token)!;
  expect(room.action(first,1,room.file.version,1,1,{type:"TRANSFER",target:ids[1]!})).toBe(true);
  expect(room.file.hostId).toBe(ids[1]);expect(room.file.players.map(x=>x.id)).toEqual(ids);
  expect(room.file.state.hands).toEqual(before);
  const next=room.me(players[1]!.token)!;
  expect(()=>room.action(next,1,room.file.version,1,1,{type:"REMOVE",target:ids[0]!})).toThrow("正在演出");
  expect(room.snap(players[0]!.token).view?.hand).toEqual(before[0]);
 });
 it("候场移出后旧凭证不可恢复；拒绝非房主改变座位",()=>{
  const {room,players}=setup(3),host=room.me(players[0]!.token)!,guest=room.me(players[1]!.token)!;
  expect(()=>room.action(guest,1,room.file.version,1,0,{type:"REMOVE",target:host.id})).toThrow("房主");
  const removed=players[2]!;
  expect(room.action(host,1,room.file.version,1,0,{type:"REMOVE",target:removed.playerId})).toBe(true);
  expect(room.me(removed.token)).toBeUndefined();
  expect(room.snap(removed.token).mySeat).toBe(null);
  expect(room.file.players.length).toBe(2);
 });
 it("派对候场移出可回滚；进行中不能移出子座",()=>{
  const {room,players}=setup(3,true),other=players[1]!;
  const seat={code:room.code,game:"scout",...other};
  const pending=room.preparePartyKick(seat,false);
  expect(room.me(other.token)).toBeUndefined();
  pending.rollback();
  expect(room.me(other.token)?.id).toBe(other.playerId);
  room.file.state=playing(3);
  expect(()=>room.preparePartyKick(seat,false)).toThrow("正在演出");
  expect(room.me(other.token)?.id).toBe(other.playerId);
 });
 it("普通房完局才允许清旧局移出；剩余人的原席凭证保持",()=>{
  const {room,players}=setup();room.file.state=finished();
  const owner=room.me(players[0]!.token)!,removed=players[1]!;
  expect(room.file.state.phase).toBe("over");
  expect(room.action(owner,1,room.file.version,1,room.file.state.round,{type:"REMOVE",target:removed.playerId})).toBe(true);
  expect(room.file.state).toBeNull();expect(room.me(removed.token)).toBeUndefined();
  expect(room.me(players[0]!.token)?.id).toBe(owner.id);
  expect(room.file.gameEpoch).toBe(2);
 });
 it("派对完局在积分持久化之前拒绝；其后要求关闭旧子桌",()=>{
  const {room,players}=setup(2,true);room.file.state=finished();
  const target={game:"scout",code:room.code,...players[1]!};
  expect(()=>room.preparePartyKick(target,false)).toThrow("正在同步结算");
  expect(room.preparePartyKick(target,true).returnToLobby).toBe(true);
  expect(room.file.state.phase).toBe("over"); // It is retired by Party only after its own save succeeds.
 });
});
