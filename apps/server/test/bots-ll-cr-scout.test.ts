import {afterEach,describe,expect,it} from "vitest";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {LoveLetterRoom} from "../src/ll-rooms.ts";
import {ScoutRoom} from "../src/scout-rooms.ts";
import {CrRooms} from "../src/cr-rooms.ts";
import {loveLetterBotMove} from "../../../packages/love-letter/src/bot.ts";
import {scoutBotMove} from "../../../packages/scout/src/bot.ts";
import {coffeeBotMove} from "../../../packages/coffee/src/bot.ts";
import type {Game} from "../../../packages/love-letter/src/engine.ts";
const dirs:string[]=[];
afterEach(()=>{for(const d of dirs.splice(0))rmSync(d,{recursive:true,force:true});});
const temp=()=>{const d=mkdtempSync(join(tmpdir(),"bots-"));dirs.push(d);return d;};

describe("情书房间人机",()=>{
 const room=()=>new LoveLetterRoom({schema:1,code:"BOTS",version:0,match:0,updatedAt:Date.now(),party:false,edition:"modern",players:[],state:null,hostId:null},temp());
 it("房主加人机后能开局，人机自己出牌，整局打完",()=>{
  const r=room(),seat=r.claim("小明"),me=r.me(seat.token)!;r.connections.set(me.id,1);
  r.action(me,r.file.version,{type:"ADD_BOT"});r.action(me,r.file.version,{type:"ADD_BOT"});
  expect(r.file.players.map(p=>p.name)).toEqual(["小明","人机1","人机2"]);
  expect(r.snap(seat.token).players.slice(1).every(p=>p.bot&&p.online)).toBe(true);
  r.action(me,r.file.version,{type:"START"});
  let t=Date.now();
  for(let i=0;i<3000&&r.file.state!.phase!=="finished";i++){
   const g=r.file.state as Game;
   if(g.phase==="round-end"){r.action(me,r.file.version,{type:"NEXT"});continue;}
   if(g.turn===0){r.action(me,r.file.version,loveLetterBotMove(g,0,()=>0)!);continue;}
   expect(r.tickBots(t,0)).toBe(true);t+=1;
  }
  expect(r.file.state!.phase).toBe("finished");
 });
 it("人机等一会儿再出；真人都离开就停手；人机座位不能被认领、不能当房主",()=>{
  const r=room(),seat=r.claim("小红"),me=r.me(seat.token)!;r.connections.set(me.id,1);
  r.action(me,r.file.version,{type:"ADD_BOT"});
  const bot=r.file.players[1]!;
  expect(r.me(bot.token)).toBeUndefined();
  expect(()=>r.action(me,r.file.version,{type:"TRANSFER",target:bot.id})).toThrow();
  r.action(me,r.file.version,{type:"START",starter:1});
  expect(r.tickBots(1000,500)).toBe(false);
  expect(r.tickBots(1400,500)).toBe(false);
  r.connections.clear();
  expect(r.tickBots(9999,0)).toBe(false);
  r.connections.set(me.id,1);
  expect(r.tickBots(10000,0)).toBe(true);
 });
 it("非房主不能加人机；开局后不能加减人机",()=>{
  const r=room(),a=r.claim("甲"),b=r.claim("乙");
  expect(()=>r.action(r.me(b.token)!,r.file.version,{type:"ADD_BOT"})).toThrow("此操作仅房主可用");
  const host=r.me(a.token)!;r.connections.set(host.id,1);r.connections.set(r.me(b.token)!.id,1);
  r.action(host,r.file.version,{type:"ADD_BOT"});const bot=r.file.players[2]!.id;
  r.action(host,r.file.version,{type:"START"});
  expect(()=>r.action(host,r.file.version,{type:"ADD_BOT"})).toThrow();
  expect(()=>r.action(host,r.file.version,{type:"REMOVE_BOT",target:bot})).toThrow();
 });
});

describe("马戏星探房间人机",()=>{
 it("房主加人机后不用等准备就能开演，人机自己锁方向、出牌，演完整场",()=>{
  const r=ScoutRoom.create("SCBT",temp()),seat=r.claim("小明"),me=r.me(seat.token)!;r.connections.set(me.id,1);
  let seq=0;const act=(a:any)=>r.action(me,++seq,r.file.version,r.file.gameEpoch,r.file.state?.round??0,a);
  act({type:"ADD_BOT"});act({type:"ADD_BOT"});
  expect(r.snap(seat.token).players.slice(1).every(p=>p.bot&&p.ready&&p.connected)).toBe(true);
  act({type:"START"});
  let t=Date.now();
  for(let i=0;i<3000&&r.file.state!.phase!=="over";i++){
   const s=r.file.state!;
   if(s.phase==="score"){act({type:"NEXT"});continue;}
   if(s.phase==="orient"&&!s.ready[0]){act({type:"LOCK",flip:false});continue;}
   if(s.phase==="play"&&s.active===0){act(scoutBotMove(s,0));continue;}
   expect(r.tickBots(t,0)).toBe(true);t+=1;
  }
  expect(r.file.state!.phase).toBe("over");
 });
 it("能移除人机，人机座位不能被认领",()=>{
  const r=ScoutRoom.create("SCB2",temp()),seat=r.claim("小红"),me=r.me(seat.token)!;r.connections.set(me.id,1);
  let seq=0;const act=(a:any)=>r.action(me,++seq,r.file.version,r.file.gameEpoch,0,a);
  act({type:"ADD_BOT"});const bot=r.file.players[1]!;
  expect(r.me(bot.token)).toBeUndefined();
  act({type:"REMOVE_BOT",target:bot.id});
  expect(r.file.players.length).toBe(1);
 });
});

describe("胡闹咖啡厅房间人机",()=>{
 it("房主加人机后开局，人机自己走位、分杯、出餐，营业到打烊",()=>{
  let now=1_000_000;
  const store=new CrRooms(temp(),()=>now),r=store.create();
  const {token}=r.claim("小明"),me=r.me(token)!;r.connections.set(me.id,1);
  r.command(me.id,{type:"ADD_BOT"},false);
  expect(r.snapshot(me).players[1]).toMatchObject({name:"人机1",online:true,bot:true});
  r.command(me.id,{type:"START"},false);
  for(let i=0;i<5000&&r.phase!=="finished";i++){
   const s=r.file.state!;
   if(s.turn===0){r.command(me.id,coffeeBotMove(s,0)!,false);continue;}
   r.tickBots(0);now+=1;
  }
  expect(r.phase).toBe("finished");
  expect(r.file.state!.seats[1].done.length+r.file.state!.seats[1].upgrades.length).toBeGreaterThan(0);
 });
 it("派对房开局可以直接补人机",()=>{
  const store=new CrRooms(temp()),made=store.createParty(["派对主人"],0,1);
  const r=store.get(made.code)!;
  expect(made.seats.length).toBe(1);
  expect(r.file.players.map(p=>!!p.bot)).toEqual([false,true]);
 });
 it("人机座位不能被认领，开局后不能移出",()=>{
  const store=new CrRooms(temp()),r=store.create();
  const {token}=r.claim("小红"),me=r.me(token)!;r.connections.set(me.id,1);
  r.command(me.id,{type:"ADD_BOT"},false);const bot=r.file.players[1]!;
  expect(r.me(bot.token)).toBeUndefined();
  r.command(me.id,{type:"START"},false);
  expect(()=>r.command(me.id,{type:"REMOVE_BOT",target:bot.id},false)).toThrow();
 });
});
