import assert from 'node:assert/strict'
import { adjudicate, medianRtt, race } from '../packages/halli-galli/src/fair.ts'

const frame = { board: 2, sentAt: 1000, valid: true }
const prior = { board: 1, sentAt: 300, valid: true }
const a = { seat: 'a', board: 2, arrived: 1540, react: 500, rtt: 40 }
const b = { seat: 'b', board: 2, arrived: 1710, react: 450, rtt: 260 }
const online = new Map([['a',40],['b',260]])
const first = adjudicate(a, frame)
const second = adjudicate(b, frame)
assert.equal(medianRtt([1,2,600,400,500,3]),350)
assert.equal(medianRtt([20,40]),30)
assert.equal(race(first, [], online).deadline,1790)
assert.equal(race(first, [], new Map()).deadline,1540)
assert.equal(race(first, [second], online).winner.seat,'b')
assert.equal(race(first, [{...second,fair:500}], online).winner.seat,'a')
for (const react of [0,-1,NaN,Infinity]) assert.equal(adjudicate({...a,react},frame)?.fair,500)
assert.equal(adjudicate({...a,react:1},frame)?.fair,380)
const late = {...b,board:1,arrived:1100}
assert.equal(adjudicate(late,frame,prior)?.board,1)
assert.equal(adjudicate(late,frame),undefined)
assert.equal(adjudicate({...late,arrived:1320},frame,prior),undefined)
assert.equal(adjudicate({...a,react:100},{...frame,valid:false},prior)?.board,1)
assert.equal(adjudicate({...a,react:150},{...frame,valid:false},prior)?.valid,false)
assert.equal(race(adjudicate(late,frame,prior),[second],online).winner.board,1)
console.log('fair calculations passed')
