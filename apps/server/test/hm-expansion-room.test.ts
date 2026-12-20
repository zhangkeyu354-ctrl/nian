/** 独立复验：使用真实 HMRoom，临时存档落盘/重载，不连接生产环境。 */
import {describe,it,expect,afterEach} from 'vitest';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {HMRoom,type HMFile} from '../src/hm-rooms.ts';
import type {HMAction} from '../../../packages/shared/src/hm-protocol.ts';
const dirs:string[]=[];
function make(){const dir=mkdtempSync(join(tmpdir(),'hm-contract-'));dirs.push(dir);return HMRoom.create('HMAB',dir,{allowFixedSeed:true});}
afterEach(()=>{for(const dir of dirs.splice(0))rmSync(dir,{recursive:true,force:true});});
const act=(r:HMRoom,t:string,c:HMAction)=>{const s=r.snapshot(t);return r.action(t,s.version,s.nextSeq!,c);};
const open={side:'D',pulse:true,trex:true,sanctuaries:true,sprites:true} as const;
const off={pulse:false,trex:false,sanctuaries:false,sprites:false} as const;
describe('自然和弦：扩展设置的房主权限、快照与存档',()=>{
  it('非房主不能调设置，设置立即同步；扩展组合启动后拒绝更改；重载保留格、手牌、回合和两名原席位',()=>{
    const r=make(),a=r.claim('房主'),b=r.claim('访客');
    expect(()=>act(r,b.token,{type:'SET_SETTINGS',...open})).toThrow('房主');
    expect(r.snapshot(b.token)).toMatchObject({side:'A',...off});
    act(r,a.token,{type:'SET_SETTINGS',...open});expect(r.snapshot(b.token)).toMatchObject(open);
    act(r,a.token,{type:'READY'});act(r,b.token,{type:'READY'});act(r,a.token,{type:'START',seed:414});
    expect(()=>act(r,a.token,{type:'SET_SETTINGS',side:'B',pulse:false})).toThrow();
    const s=r.file.state!,cur=s.players[s.active].seatId===a.playerId?a:b;
    act(r,cur.token,{type:'spirit',pick:0});act(r,cur.token,{type:'sanctuary',slot:0});
    const before=r.snapshot(cur.token);expect(before.view!.players[s.active].sanctuaries).toHaveLength(1);
    expect(before.view).not.toHaveProperty('sanctuaryDeck');
    const loaded=new HMRoom(JSON.parse(readFileSync(join(r.directory,'HMAB.json'),'utf8')) as HMFile,r.directory);
    for(const seat of [a,b]){const next=loaded.snapshot(seat.token);expect(next).toMatchObject({...open,mySeat:seat.playerId});
      expect(next.view).toEqual(r.snapshot(seat.token).view);expect(next.nextSeq).toBe(r.snapshot(seat.token).nextSeq);}
    expect(loaded.snapshot(cur.token).players).toHaveLength(2);
  });
  it('同一次设置含非法开关时不半更新；旧房 JSON 无扩展字段时仍按 A/B 创建纯基础牌组',()=>{
    const r=make(),a=r.claim('房主');
    expect(()=>act(r,a.token,{type:'SET_SETTINGS',side:'D',pulse:true,sprites:'否'} as unknown as HMAction)).toThrow();
    expect(r.snapshot(a.token)).toMatchObject({side:'A',...off});
    act(r,a.token,{type:'SET_SETTINGS',count:1,side:'B'});
    const old=JSON.parse(readFileSync(join(r.directory,'HMAB.json'),'utf8')) as HMFile;
    for(const k of ['pulse','trex','sanctuaries','sprites'] as const)delete old[k];
    const loaded=new HMRoom(old,r.directory,{allowFixedSeed:true});expect(loaded.snapshot(a.token)).toMatchObject({side:'B',...off});
    act(loaded,a.token,{type:'READY'});act(loaded,a.token,{type:'START',seed:2});
    expect(loaded.file.state!.players[0].board).toHaveLength(23);
    expect(loaded.file.state!.deck.length+loaded.file.state!.display.length).toBe(32);
    expect(loaded.file.state!.players[0].spiritOffer).toHaveLength(0);
  });
});

import { harmoniesParty } from '../src/party-adapters/hm.ts';
it('同一批人再开子桌仍保留房主的版图及四个扩展选项',()=>{
  const seed=make(), rooms=new Map<string,HMRoom>(), adapter=harmoniesParty(rooms,seed.directory);
  const members=[{name:'房主'},{name:'朋友'}], first=adapter.start(members,{addBots:0,short:true,settings:{spirits:true,...open}});
  const r=rooms.get(first.code)!;
  expect(r.file.state).toBeNull();expect(adapter.replaySettings(first.code)).toBeUndefined();
  expect(r.snapshot(first.seats[1].token)).toMatchObject(open);
  act(r,first.seats[0].token,{type:'START'});r.file.state!.phase='ended';
  const replay=adapter.start(members,{addBots:0,short:true,settings:adapter.replaySettings(first.code)});
  expect(rooms.get(replay.code)!.snapshot(replay.seats[0].token)).toMatchObject(open);
});
