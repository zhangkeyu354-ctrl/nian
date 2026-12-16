import {afterEach,describe,expect,it} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {apply,setup} from "../../../packages/coffee/src/engine.ts";
import {CrRooms} from "../src/cr-rooms.ts";
import {CR_OFFLINE_MS} from "../src/cr-offline.ts";
const paths:string[]=[];
afterEach(()=>{while(paths.length)rmSync(paths.pop()!,{recursive:true,force:true});});
function ready(n=2){
 const dir=mkdtempSync(join(tmpdir(),"coffee-offline-"));paths.push(dir);
 let now=10_000; const clock=()=>now;const store=new CrRooms(dir,clock);
 const room=store.create(),players=Array.from({length:n},(_,i)=>room.claim("玩家"+i));
 const ids=players.map(x=>x.playerId);
 ids.forEach(id=>room.connections.set(id,1));
 room.command(ids[0],{type:"START"},false);
 const turn=()=>room.file.state!.turn;
 const phase=()=>room.phase;
 const choose=()=>{
   const placements=n===2?[15,4,12,1]:[15,12,8,4].slice(4-n);
   for(const cell of placements)room.command(ids[turn()],{type:"PLACE",cell,cup:0},false);
 };
 const online=(i:number,on:boolean)=>{if(on)room.connections.set(ids[i],1);else room.connections.delete(ids[i]);room.observeOffline();};
 const advance=(ms:number)=>{now+=ms;return room.tickOffline();};
 return {store,dir,clock,room,ids,players,turn,phase,choose,online,advance};
}
describe("Coffee Rush 本站离线规则",()=>{
 it("在线绝不计时；断线 89.999 秒不动、90 秒精确代一步完整合法回合且只提交一次，双人照常自补",()=>{
  const t=ready();t.choose();
  const before=t.room.file.version;expect(t.advance(10*CR_OFFLINE_MS)).toBe(false);
  const wish=structuredClone(t.room.file.state!);
  apply(wish,0,{type:"ROUTE",pawn:0,cells:[0]});
  apply(wish,0,{type:"POUR",plan:[{},{},{}],empty:[false,false,false]});apply(wish,0,{type:"END"});
  t.online(0,false);expect(t.room.snapshot().offline).toMatchObject({waiting:true,seat:0,seconds:90});
  expect(t.advance(CR_OFFLINE_MS-1)).toBe(false);expect(t.room.file.version).toBe(before);
  expect(t.advance(1)).toBe(true);expect(t.room.file.state).toEqual(wish);expect(t.room.file.version).toBe(before+1);
  expect(t.room.snapshot().offline).toEqual({waiting:false,seat:0,kind:"turn"});
  expect(wish.turnReport).toMatchObject({served:0,dispatch:[],refill:1});
  expect(t.advance(120_000)).toBe(false);expect(t.room.file.version).toBe(before+1);
  const loaded=new CrRooms(t.dir,t.clock).get(t.room.code)!;expect(loaded.file.state).toEqual(wish);expect(loaded.tickOffline()).toBe(false);
 });
 it("先手轮次只有旁观者时不推进；重连取消旧计时；再次失联完整重计；换到下一席不接续",()=>{
  const t=ready();t.choose();
  t.online(1,false);t.online(0,false);t.room.connections.set("无座位观战者",1);
  expect(t.advance(CR_OFFLINE_MS*2)).toBe(false);expect(t.room.snapshot().offline).toBeUndefined();
  t.online(1,true);expect(t.advance(CR_OFFLINE_MS-1)).toBe(false);
  t.online(0,true);expect(t.advance(500)).toBe(false);expect(t.room.snapshot().offline).toBeUndefined();
  t.online(0,false);expect(t.advance(CR_OFFLINE_MS-1)).toBe(false);expect(t.advance(1)).toBe(true);
  expect(t.turn()).toBe(1);expect(t.advance(CR_OFFLINE_MS)).toBe(false);
 });
 it("双棋中首棋没有合法停步就换第二枚棋的最短路线，不支付冲刺也不升级",()=>{
  const t=ready();t.choose();const state=t.room.file.state!;
  state.seats[0].pawns=[0,10];state.seats[1].pawns=[1,4];state.seats[0].rush=2;
  t.online(0,false);expect(t.advance(CR_OFFLINE_MS)).toBe(true);
  const after=t.room.file.state!;
  expect(after.seats[0].pawns).toEqual([0,6]);expect(after.seats[0].rush).toBe(2);
  expect(after.seats[0].upgrades).toEqual([]);expect(after.turnReport?.served).toBe(0);
 });
 it("已经走完不再走，分杯断线退还未倒料且保留杯内，核单断线按原引擎老化、罚单/结束与比分",()=>{
  const t=ready();t.choose();
  t.room.command(t.ids[0],{type:"ROUTE",pawn:0,cells:[5,6]},false);
  const prior=structuredClone(t.room.file.state!);const expected=structuredClone(prior);
  apply(expected,0,{type:"POUR",plan:[{},{},{}],empty:[false,false,false]});
  apply(expected,0,{type:"END"});
  t.online(0,false);expect(t.advance(90_000)).toBe(true);
  expect(t.room.file.state).toEqual(expected);
  expect(t.room.file.state!.seats[0].pawns).toEqual(prior.seats[0].pawns);
  t.online(0,true);
  const r=t.room.file.state!;
  const one=r.seats[1].pawns[0];const via=one===15?14:one+1;
  t.room.command(t.ids[1],{type:"ROUTE",pawn:0,cells:[via]},false);
  t.room.command(t.ids[1],{type:"POUR",plan:[{chocolate:1},{},{}],empty:[false,false,false]},false);
  const current=t.room.file.state!;
  current.seats[1].lost=4;
  current.seats[1].orders[3].push(current.deck.pop()!);
  const exact=structuredClone(current);apply(exact,1,{type:"END"});
  t.online(1,false);expect(t.advance(90_000)).toBe(true);
  expect(t.room.file.state).toEqual(exact);expect(t.phase()).toBe("finished");
  expect(t.room.file.state!.seats[1].cups[0].chocolate).toBe(1);
  expect(t.advance(90_000)).toBe(false);
  t.room.command(t.ids[0],{type:"RESTART"},false);expect(t.phase()).toBe("lobby");
  expect(t.advance(90_000)).toBe(false);expect(t.room.snapshot().offline).toBeUndefined();
 });
 it("开场断线只代放一枚，不代下一步且新连接后可以自行继续",()=>{
  const t=ready(4);
  expect(t.turn()).toBe(3);expect(t.phase()).toBe("place");
  t.online(3,false);expect(t.advance(89_999)).toBe(false);
  expect(t.advance(1)).toBe(true);
  expect(t.room.file.state?.seats[3].pawns).toEqual([0]);expect(t.turn()).toBe(2);expect(t.phase()).toBe("place");
  expect(t.room.snapshot().offline).toMatchObject({waiting:false,kind:"place"});
  expect(t.advance(90_000)).toBe(false);
  expect(t.room.file.state?.seats[2].pawns).toEqual([]);
 });
 it("丢失连接的旧轮次重启后不沿用；另一真人重新回桌才从头计一次",()=>{
  const t=ready();t.choose();t.online(0,false);expect(t.advance(88_000)).toBe(false);
  const reopened=new CrRooms(t.dir,t.clock).get(t.room.code)!;
  expect(reopened.tickOffline()).toBe(false);
  reopened.connections.set(t.ids[1],1);reopened.observeOffline();
  expect(t.advance(2_000)).toBe(true);
  expect(reopened.tickOffline()).toBe(false);
  expect(reopened.file.state?.turn).toBe(0);
 });
});
