import { describe, expect, it } from "vitest";
import { countAt, tallyBeats } from "../src/reveal.ts";
import { advance, DEFAULT_RULES, matchView, putBallot, startMatch } from "../src/rules.ts";

describe("画桌计票与保密", () => {
  it("只读取公开计数，没有原始投票人的编号或夜间投票", () => {
    const people = Array.from({length: 5},(_,i)=>({id:"p"+i,name:"玩家"+i,style:i}));
    const m = startMatch(people,DEFAULT_RULES,[{id:"test",text:"小鸟追纸飞机",reveals:[[2],[2,3],[2,3,5]]}],4,"tally",1000);
    advance(m,m.until!);advance(m,m.until!);
    for(const [from,target] of [["p0","p2"],["p1","p2"],["p2",null],["p3","p2"],["p4","p3"]] as const) putBallot(m,from,target,true,m.since+1);
    const spectator = matchView(m,null,m.since);
    expect(spectator.day).toBeNull();
    expect(spectator.selected).toBeNull();
    expect(JSON.stringify(spectator)).not.toContain("dayVotes");
    advance(m,m.since+71);
    const v=matchView(m,null,m.since);
    expect(v.day?.counts).toEqual({p2:3,p3:1});
    expect(v.day?.seat).toBe("p2");
    expect(tallyBeats(v.day,people)).toEqual([{seat:"p2"},{seat:"p3"},{seat:"p2"},{seat:"p2"},{seat:null}]);
    expect(v.night?.counts).toBeUndefined();
  });
  it("12票可在固定的四秒内展示；窄窗口也不推迟", () => {
    const twelve=Array.from({length:12},(_,i)=>({id:"p"+i}));
    const beats=tallyBeats({seat:"p0",reason:"selected",counts:{p0:12}},twelve);
    expect(beats.length).toBe(12);
    expect(countAt(4000,0,12)).toEqual({shown:0,resolved:false});
    expect(countAt(4000,960,12).shown).toBeGreaterThan(0);
    expect(countAt(4000,1830,12)).toEqual({shown:12,resolved:false});
    expect(countAt(4000,2100,12)).toEqual({shown:12,resolved:true});
    expect(countAt(1700,1550,12)).toEqual({shown:12,resolved:true});
  });
  it("全空或跳过不会生成虚构的候选者", () => {
    expect(tallyBeats({seat:null,reason:"empty",counts:{},skips:3},[{id:"p"}])).toEqual([{seat:null},{seat:null},{seat:null}]);
    expect(countAt(4000,670,0)).toEqual({shown:0,resolved:true});
    expect(tallyBeats(null,[{id:"p"}])).toEqual([]);
  });
});
