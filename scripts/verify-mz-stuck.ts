import {strict as assert} from 'node:assert'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {MzRooms} from '../apps/server/src/mz-rooms.ts'
import {actors} from '../packages/not-a-hat/src/engine.ts'
const dir=mkdtempSync(join(tmpdir(),'mz-resume-'))
let now=100
const clock=()=>now
let store=new MzRooms(dir,clock)
const r=store.create(),a=r.claim('麦芽'),b=r.claim('葡萄')
for(const p of [a,b])r.connections.set(p.playerId,1)
r.command(a.playerId,{type:'START'},false)
r.command(a.playerId,{type:'READY'},false)
assert.throws(()=>r.command(a.playerId,{type:'READY'},false))
r.connections.delete(b.playerId);r.tick()
now+=44999;r.tick()
assert.equal(r.snapshot().players[1].auto,false)
now++;r.tick()
assert.equal(r.snapshot().players[1].auto,true)
assert.equal(r.file.state!.phase,'show')
r.connections.set(b.playerId,1);r.tick()
assert.equal(r.snapshot().players[1].auto,false)
r.connections.clear();r.tick()
now+=200000;r.tick()
assert.equal(r.file.state!.phase,'show')
store=new MzRooms(dir,clock)
const restored=store.get(r.code)!
assert.deepEqual(restored.file.state,r.file.state)
for(const p of [a,b])restored.connections.set(p.playerId,1)
restored.tick();now+=1901;restored.tick()
assert.equal(restored.file.state!.phase,'write')
const game=restored.file.state!,who=actors(game)[0]
assert.throws(()=>restored.command(restored.file.players[1-who].id,{type:'SEND',text:'牙刷'},false))
for(const p of [undefined,...restored.file.players]){
 const snap=restored.snapshot(p)
 assert.deepEqual(Object.keys(snap.view!.fly!),['id','edition','direction','color'])
 assert(!JSON.stringify(snap).includes(a.token))
}
now+=60001;restored.tick();assert.equal(restored.snapshot().view!.claim,'想不起来了')
now+=30001;restored.tick();assert.equal(restored.snapshot().view!.phase,'accept')
console.log('duplicate, ownership, 45s takeover/return, pause, disk resume, seat/spectator privacy and timeouts OK')
