import {describe,expect,it} from "vitest";
import type {AchievementRound} from "../../../packages/shared/src/ca/achievements.ts";
import {addCaMark,normaliseCaMarks} from "../src/ca/ca-achievement-store.ts";

const k=(i:number)=>"a".repeat(24)+":"+i;
const round:AchievementRound={edition:"base",eligibility:"eligible",checks:[
 {id:"base-normal-1",verdict:"met",actual:90,needed:80},
 {id:"base-normal-2",verdict:"met",actual:90,needed:85},
 {id:"base-normal-3",verdict:"not-met",actual:79,needed:90},
 {id:"base-normal-15",verdict:"check-required",actual:2,needed:3},
]};
describe("普通成就手册",()=>{
 it("同一局只选一次，同一项不能另局刷；另局可选另一项",()=>{
  const first=addCaMark([],round,k(1),"base-normal-1");
  expect(first.status).toBe("claimed");
  expect(first.marks).toEqual([{id:"base-normal-1",matchKey:k(1)}]);
  expect(addCaMark(first.marks,round,k(1),"base-normal-2").status).toBe("used-match");
  expect(addCaMark(first.marks,round,k(2),"base-normal-1").status).toBe("already-earned");
  expect(addCaMark(first.marks,round,k(2),"base-normal-2").marks).toHaveLength(2);
 });
 it("未达标/待核/非赢家/错误版/无对局标识均不能认领",()=>{
  expect(addCaMark([],round,k(1),"base-normal-3").status).toBe("not-eligible");
  expect(addCaMark([],round,k(1),"base-normal-15").status).toBe("not-eligible");
  expect(addCaMark([],round,k(1),"landmarks-normal-1").status).toBe("not-eligible");
  expect(addCaMark([],round,"","base-normal-1").status).toBe("not-eligible");
  expect(addCaMark([],{...round,eligibility:"base-not-winner"},k(1),"base-normal-1").status).toBe("not-eligible");
 });
 it("丢弃重复/未知成就和无效标识，不把本地故障当已领",()=>{
  expect(normaliseCaMarks({})).toEqual([]);
  expect(normaliseCaMarks([{id:"base-normal-1",matchKey:k(1)},null,{id:"base-normal-2",matchKey:k(1)},
   {id:"base-normal-1",matchKey:k(2)},{id:"base-normal-44",matchKey:k(3)},
   {id:"landmarks-normal-20",matchKey:"分享口令"},{id:"landmarks-normal-17",matchKey:k(3),secret:"ignored"}])).toEqual(
    [{id:"base-normal-1",matchKey:k(1)},{id:"landmarks-normal-17",matchKey:k(3)}]);
 });
});
