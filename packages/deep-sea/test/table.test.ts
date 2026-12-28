import {it,expect} from 'vitest'
import {deal,move,view,collect,deck} from '../table.ts'
import {achieved} from '../tasks.ts'
for(const n of [3,4,5] as const){
 it(n+'人发牌、隐藏信息、传递与跟牌',()=>{
  const t=deal(n,deck)
  expect(t.hands.flat().sort()).toEqual(deck.slice().sort())
  expect(t.hands[0].length).toBe(Math.ceil(40/n))
  expect(t.hands[t.cap]).toContain('s4')
  for(let p=0;p<n;p++){
   const data=JSON.stringify(view(t,p))
   for(const c of t.hands[(p+1)%n]) expect(data).not.toContain('"'+c+'"')
  }
  for(let i=1;i<n;i++)expect(move(t,t.turn,'pass','')).toBe(true)
  expect(move(t,t.turn,'pass','')).toBe(false)
  expect(move(t,t.turn,'accept','')).toBe(true)
  expect(t.turn).toBe(t.cap)
  const p=(t.cap+1)%n
  const visible=t.hands[p][0]
  expect(move(t,p,'signal',visible)).toBe(true)
  expect(move(t,p,'signal',visible)).toBe(false)
  expect(view(t,t.cap).signals[p]?.[0]).toBe(visible)
  expect(move(t,p,'play',visible)).toBe(false)
  expect(move(t,t.cap,'play',visible)).toBe(false)
  expect(move(t,t.cap,'play',t.hands[t.cap][0])).toBe(true)
  expect(move(t,p,'play',t.hands[p].at(-1)!)).toBe(false)
  expect(move(t,p,'play',visible)).toBe(true)
  expect(t.signals[p]).toBe(null)
  expect(t.used[p]).toBe(true)
  expect(move(t,t.turn,'signal',t.hands[t.turn][0])).toBe(false)
 })
 it(n+'人总和下限与潜艇',()=>{
  const limit={3:8,4:12,5:16}[n]
  const win=(colorTotal:number,hasSubmarine=false)=>achieved(49,0,n,[{winner:0,winningRank:2,colorTotal,hasSubmarine}])
  expect(win(limit)).toBe(false)
  expect(win(limit-1)).toBe(true)
  expect(win(limit-1,true)).toBe(false)
 })
}
it('船长连赢两墩立即成功，结算期间和结束后拒绝出牌',()=>{
 const t=deal(3,deck)
 const p=t.cap
 move(t,p,'accept','')
 for(const card of ['s4','s1']){
  expect(move(t,p,'play',card)).toBe(true)
  while(t.phase==='play')expect(move(t,t.turn,'play',view(t,t.turn).legal[0])).toBe(true)
  expect(t.turn).toBe(p)
  expect(move(t,p,'play',t.hands[p][0])).toBe(false)
  collect(t)
 }
 expect(t.phase).toBe('won')
 expect(move(t,p,'play',t.hands[p][0])).toBe(false)
})
it('多任务轮选，不允许跳过、越权、重复认领或未分完先出牌',()=>{
 const t=deal(5,deck,true),p=t.cap
 expect(move(t,p,'pass','')).toBe(false)
 expect(move(t,p,'play','s4')).toBe(false)
 expect(move(t,p,'accept','49')).toBe(true)
 expect(move(t,p,'accept','85')).toBe(false)
 expect(move(t,t.turn,'accept','49')).toBe(false)
 for(const id of [...t.pool])expect(move(t,t.turn,'accept',String(id))).toBe(true)
 expect(t.turn).toBe(p)
 expect(t.phase).toBe('play')
})
for(const dir of ['left','right']){
 it('求救 '+dir+'，同时换牌、不可传潜艇和泄露队友选择',()=>{
  const t=deal(4,deck)
  move(t,t.cap,'accept','')
  expect(move(t,0,'rescue',dir)).toBe(true)
  expect(move(t,0,'agree','')).toBe(false)
  for(const p of [1,2,3])move(t,p,'agree','')
  expect(move(t,t.cap,'give','s4')).toBe(false)
  const cards=t.hands.map(h=>h[0])
  cards.forEach((c,i)=>{
    expect(move(t,i,'give',c)).toBe(true)
    expect(move(t,i,'give',c)).toBe(false)
    if(i<3)expect(JSON.stringify(view(t,3))).not.toContain('"'+c+'"')
  })
  cards.forEach((c,i)=>expect(t.hands[(i+(dir==='left'?1:3))%4]).toContain(c))
  expect(new Set(t.hands.flat()).size).toBe(40)
  expect(t.rescue).toBe(true)
  expect(move(t,0,'rescue',dir)).toBe(false)
 })
}
it('拒绝求救后原手牌不变，通信后不再开放求救',()=>{
 const t=deal(3,deck)
 const h=t.hands.map(a=>a.slice())
 move(t,t.cap,'accept','')
 move(t,0,'rescue','left')
 expect(move(t,1,'cancel','')).toBe(true)
 expect(t.hands).toEqual(h)
 expect(move(t,2,'signal',h[2][0])).toBe(true)
 expect(move(t,0,'rescue','left')).toBe(false)
})
