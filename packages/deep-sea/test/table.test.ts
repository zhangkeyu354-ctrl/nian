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
