import { expect, it, describe } from "vitest";
import { conflict, difficulty, draw, rule, clash, mustRedeal, CAPTAIN_BANNED, proveAssignment, drawTutorial, type Alloc } from "../missions.ts";
import { collect, deal, deck, duo, expire, move, redeal, view, type Count, type Table } from "../table.ts";
import catalog from "../catalog.json" with { type: "json" };
import { judge } from "../judge.ts";
const seeded = (s: number) => (k: number) => { s = (s * 48271) % 2147483647; return s % k; };
const mix = (r: (k: number) => number) => { const a = deck.slice(); for (let i = a.length - 1; i > 0; i--) { const j = r(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const setup = (m: number, n: Count, r: (k: number) => number, timed = false) => { const x = rule(m, timed); return { ids: draw(m, n, r, timed), alloc: x.alloc, comm: x.comm, need: x.need, seconds: x.seconds }; };
it("难度表 96 项齐全，都写明来源", () => {
  expect(catalog.length).toBe(96);
  for (const c of catalog) { expect(c.difficulty.length).toBe(3); expect(c.difficulty.every(d => d >= 1 && d <= 7)).toBe(true); expect(c.adopted).toContain("第三方"); }
});
describe.each([3, 4, 5] as const)("%i 人抽任务", n => {
  it("每一关都正好凑满难度、不重复、没有明显冲突", () => {
    const r = seeded(41 + n);
    for (let m = 1; m <= 32; m++) for (const timed of [false, true]) for (let i = 0; i < 25; i++) {
      const x = rule(m, timed), ids = draw(m, n, r, timed);
      if (!x.level) { if (m !== 32) expect(ids).toEqual([]); continue; }
      expect(ids.reduce((a, id) => a + difficulty(id, n), 0), `第 ${m} 关`).toBe(x.level);
      expect(new Set(ids).size).toBe(ids.length);
      const one = x.alloc === "captain" || x.alloc === "one" || x.need === 1;
      expect(conflict(ids, n, one ? "one" : x.alloc)).toBe(-1);
      expect(proveAssignment(ids, n, one ? "one" : x.alloc)).not.toBe("impossible");
    }
  });
  it("牌够时先避开刚用过的任务", () => { const used = draw(20, n, seeded(3)); expect(draw(20, n, seeded(8), false, used).some(id => used.includes(id))).toBe(false); });
});
it("规则书举的冲突：不同人赢第一墩和赢前两墩；同一人则可以", () => {
  expect(clash(79, 78, 4, false)).toBe(true); expect(clash(79, 78, 4, true)).toBe(false);
  expect(clash(74, 79, 4, true)).toBe(true); expect(clash(74, 79, 4, false)).toBe(false);
  expect(clash(81, 82, 4, true)).toBe(true); expect(clash(43, 39, 4, true)).toBe(true); expect(clash(43, 39, 4, false)).toBe(false);
  expect(clash(22, 26, 4, false)).toBe(true); expect(clash(24, 67, 4, true)).toBe(true); expect(clash(16, 20, 4, false)).toBe(true);
  expect(clash(74, 71, 4, true)).toBe(false); expect(clash(75, 85, 4, true)).toBe(true); expect(clash(55, 57, 4, true)).toBe(true);
});
it("必败的潜艇牌型重新发牌", () => {
  expect(mustRedeal([51], [["s1", "s2", "s3", "s4"], []])).toBe(true); expect(mustRedeal([52], [["s1", "s4"], []])).toBe(true); expect(mustRedeal([52], [["s2", "s4"], []])).toBe(false);
  expect(mustRedeal([58], [["s1", "s2", "s3", "s4", "p7"]])).toBe(true); expect(mustRedeal([74], [["s1", "s2", "s3", "s4"]])).toBe(false);
});
/** 随机但合法地把一局走完；同时查每一步的公开状态没有泄露别人的牌 */
function run(t: Table, r: (k: number) => number, people: number[]) {
  for (let step = 0; step < 400 && t.phase !== "won" && t.phase !== "lost"; step++) {
    if (t.phase === "take") { collect(t); continue; }
    const views = people.map(p => view(t, p));
    views.forEach((v, i) => {
      const text = JSON.stringify(v), open = new Set([...t.trick.map(x => x[1]), ...t.signals.flatMap(s => s ? [s[0]] : []), ...(t.extra ?? []).flat().map(s => s[0]), ...(t.partner?.up ?? [])]);
      t.hands.forEach((h, q) => { if (q !== people[i]) for (const c of h) if (!open.has(c)) expect(text.includes('"' + c + '"'), c).toBe(false); });
      if (t.forecasts?.[91] !== undefined && t.objectives.find(o => o[1] === 91)![0] !== people[i] && !v.partner) expect((v as any).forecasts[91]).toBe(null);
    });
    const who = (q: number) => q;
    if (t.phase === "claim") {
      const forced = views[0].forced;
      if (t.alloc === "captain") {
        const q = t.offered ? (t.cap + 1) % t.n : t.cap;
        const action = !t.offered && t.pool.some(id => CAPTAIN_BANNED.includes(id)) ? "offer" : "yes";
        expect(move(t, q, action, "")).toBe(true);
      } else expect(move(t, who(t.turn), forced || r(3) === 0 ? "yes" : "no", "")).toBe(true);
      continue;
    }
    if (t.phase === "share") {
      if (t.pool.length) {
        let ok = false;
        const owners = t.owners ?? Array.from({length:t.n},(_,i)=>i);
        const sorted = owners.slice().sort((a,b)=>Number(t.objectives.some(o=>o[0]===a))-Number(t.objectives.some(o=>o[0]===b)));
        for(const q of sorted) {
          for(const id of [...t.pool]) if(move(t,q,"take",String(id))){ok=true;break}
          if(ok)break;
        }
        expect(ok).toBe(true); continue;
      }
      const p = people.find((_, i) => (views[i] as any).mayReady);
      if (p === undefined) { // 两名志愿者都要有任务
        const idle = t.owners!.find(q => !t.objectives.some(o => o[0] === q))!, x = t.objectives.find(o => idle !== t.cap || !CAPTAIN_BANNED.includes(o[1]))!; expect(move(t, x[0], "back", String(x[1]))).toBe(true); expect(move(t, idle, "take", String(x[1]))).toBe(true); continue;
      }
      expect(move(t, p, "ready", "")).toBe(true); continue;
    }
    if (t.phase === "draft") {
      const v = view(t, t.turn) as any, banned = t.turn === t.cap && t.partner === undefined ? v.banned[t.cap] : v.banned[t.turn], ok = t.pool.filter(id => !banned.includes(id));
      expect(ok.length || v.canPass, "选任务卡住").toBeTruthy();
      expect(move(t, t.turn, ok.length ? "accept" : "pass", String(ok[0] ?? ""))).toBe(true); continue;
    }
    const due = (views[0] as any).due as [number, number][];
    if (due.length) { expect(view(t, t.turn).legal).toEqual([]); expect(move(t, due[0][0], "forecast", due[0][1] + ":2")).toBe(true); continue; }
    if (t.seconds && !t.clock) { expect(move(t, t.cap, "clock", "")).toBe(true); continue; }
    const p = t.turn, legal = p === 2 && t.partner ? view(t, t.cap).partner!.legal : view(t, p).legal;
    expect(legal.length, "没有能出的牌").toBeGreaterThan(0);
    expect(move(t, p, "play", legal[r(legal.length)])).toBe(true);
  }
  expect(["won", "lost"]).toContain(t.phase);
}
describe.each([2, 3, 4, 5] as const)("%i 人", n => {
  it("32 关都能从分任务走到结局，不卡住、不泄密", () => {
    const r = seeded(900 + n), k = (n === 2 ? 3 : n) as Count;
    for (let m = 1; m <= 32; m++) for (const timed of rule(m, true).seconds ? [false, true] : [false]) for (let i = 0; i < 6; i++) {
      const s = setup(m, k, r, timed), rank = 1 + r(9);
      let t: Table; do t = n === 2 ? duo(mix(r), r(26), false, m, rank, s) : deal(n, mix(r), false, m, rank, s); while (redeal(t, s.ids));
      run(t, r, n === 2 ? [0, 1] : [...Array(n).keys()]);
    }
  });
});
const table = (m: number, ids: number[], timed = false) => { const x = rule(m, timed); return deal(4, deck, false, m, 1, { ids, alloc: x.alloc, comm: x.comm, need: x.need, seconds: x.seconds }); };
it("第 14 关：从船长左手挨个问，最后一人（船长）不能拒绝", () => {
  const t = table(14, [79, 85]), c = t.cap, q = (i: number) => (c + i) % 4;
  expect(move(t, c, "yes", "")).toBe(false);
  for (const i of [1, 2, 3]) expect(move(t, q(i), "no", "")).toBe(true);
  expect(move(t, c, "no", "")).toBe(false); expect(move(t, c, "yes", "")).toBe(true);
  expect(t.objectives).toEqual([[c, 79], [c, 85]]); expect(t.phase).toBe("play"); expect(view(t, 0).comm).toBe("cur");
});
it("第 10 关：转交后只能在第一墩之前通信", () => {
  const t = table(10, [79]), c = t.cap, q = (c + 2) % 4;
  expect(move(t, q, "yes", "")).toBe(false); expect(move(t, c, "offer", "")).toBe(true); expect(move(t, q, "yes", "")).toBe(true);
  expect(t.early).toBe(true); expect(t.turn).toBe(c);
  expect(view(t, q).marks.length).toBeGreaterThan(0);
  while (view(t, 0).phase === "play") move(t, t.turn, "play", view(t, t.turn).legal[0]); collect(t);
  if (view(t, 0).phase === "play") expect(view(t, q).marks).toEqual([]);
});
it("第 19 关：船长先拿最难的；船长不能拿和自己比的任务", () => {
  const t = table(19, [4, 86, 79]), top = [86, 79].sort((a, b) => difficulty(b, 4) - difficulty(a, 4));
  expect(move(t, t.cap, "accept", "4")).toBe(false); expect(move(t, t.cap, "accept", String(top[1]))).toBe(false); expect(move(t, t.cap, "accept", String(top[0]))).toBe(true);
});
it("第 25 关：船长不拿任务", () => { const t = table(25, [79, 80, 49, 50]); expect(t.turn).toBe((t.cap + 1) % 4); for (const id of [...t.pool]) expect(move(t, t.turn, "accept", String(id))).toBe(true); expect(t.objectives.some(o => o[0] === t.cap)).toBe(false); });
it("第 16 关：不限时就不能通信；限时到点算失败", () => {
  const go = (t: Table) => move(t, (t.cap + 1) % 4, "yes", "");
  const a = table(16, [85]); go(a); expect(view(a, 0).marks).toEqual([]);
  const b = table(16, [85], true); go(b); expect(view(b, b.cap).legal).toEqual([]); expect(move(b, b.cap, "clock", "")).toBe(true); expect(view(b, 0).marks.length).toBeGreaterThan(0); expect(move(b, 0, "rescue", "left")).toBe(false);
  expire(b); expect(b.phase).toBe("lost"); expect(view(b, 0).timeout).toBe(true);
});
it("预测：90 公开，91 保密，求救换牌后重写", () => {
  const t = table(17, [90, 91]); move(t, 1, "take", "90"); move(t, 2, "take", "91"); for (const p of [0, 1, 2, 3]) expect(move(t, p, "ready", "")).toBe(true);
  expect(view(t, t.turn).legal).toEqual([]); expect(move(t, 1, "forecast", "91:3")).toBe(false); expect(move(t, 1, "forecast", "90:3")).toBe(true); expect(move(t, 2, "forecast", "91:1")).toBe(true);
  expect(view(t, 0).forecasts).toEqual({ 90: 3, 91: null }); expect(view(t, 2).forecasts[91]).toBe(1);
  move(t, 0, "rescue", "left"); for (const p of [1, 2, 3]) move(t, p, "agree", ""); for (const p of [0, 1, 2, 3]) expect(move(t, p, "give", t.hands[p].find(c => c[0] !== "s")!)).toBe(true);
  expect(view(t, 0).due.length).toBe(2);
});

/** 独立复核时原码可以真实抽到这些任务；官方 pp.13–14 要换同难度。 */
const lcg = (seed: number) => (k: number) => (seed = (Math.imul(seed,1664525)+1013904223)>>>0) % k;
it.each([
  [5,3,100,[1,2]],
  [6,3,64,[1,3,67]],
  [6,3,1125,[2,3]],
  [6,3,370,[19,5,4]],
  [6,4,155,[4,6]],
  [6,4,767,[5,6]],
  [6,5,767,[5,6]],
] as [number,Count,number,number[]][])("第%i关 %i人 seed%i 不再抽出必败组合",(m,n,s,bad)=>{
  const alloc=rule(m).alloc, ids=draw(m,n,lcg(s));
  expect(proveAssignment(bad,n,alloc)).toBe("impossible");
  expect(conflict(bad,n,alloc)).toBeGreaterThanOrEqual(0);
  expect(conflict(ids,n,alloc)).toBe(-1);
  expect(proveAssignment(ids,n,alloc)).toBe("possible");
  expect(ids.reduce((a,id)=>a+difficulty(id,n),0)).toBe(rule(m).level);
});
it("全组矛盾不能只检查两牌；还有足够任务可同人领取时不应误替换",()=>{
  // 三人各领一张，4、5 禁领船长迫使船长拿1，但4要求另一人多过船长。
  expect(clash(1,4,3,false)).toBe(false);
  expect(clash(1,5,3,false)).toBe(false);
  expect(clash(4,5,3,false)).toBe(false);
  expect(proveAssignment([1,4,5],3,"turns")).toBe("impossible");
  expect(proveAssignment([79,78],4,"free")).toBe("possible");
  expect(proveAssignment([79,78,16,17,18],3,"turns")).toBe("possible");
  expect(proveAssignment([76,81],4,"free")).toBe("possible");
  expect(proveAssignment([4,5],3,"ask")).toBe("possible");
  expect(proveAssignment([4,5,6],3,"ask")).toBe("impossible");
  // 同一个获胜墩不能同时用不同数字作赢墩牌；只赢一墩时不可完成两项。
  expect(proveAssignment([9,10,83],4,"one")).toBe("impossible");
  expect(proveAssignment([46,47,83],4,"one")).toBe("impossible");
  expect(proveAssignment([7,8,83],5,"one")).toBe("impossible");
  expect(proveAssignment([7,8,83],4,"one")).toBe("possible");
});
it("退化随机源也不会无限循环；所有人数/关卡(含限时)稳定抽取合法组",()=>{
  for(const n of [3,4,5] as const)for(let m=1;m<=32;m++)for(const timed of [false,true]){
    const r=rule(m,timed),ids=draw(m,n,()=>0,timed);
    if(m!==32)expect(ids.reduce((a,id)=>a+difficulty(id,n),0)).toBe(r.level);
    expect(proveAssignment(ids,n,r.alloc==="ask"&&r.need===1?"one":r.alloc)).not.toBe("impossible");
  }
});
it("官方单任务教学随机抽本人数难度1，特殊关仍然可以抽到比较船长任务",()=>{
  for(const n of [3,4,5] as const){
    const expected=catalog.filter(c=>difficulty(c.id,n)===1).map(c=>c.id);
    expect(expected.map((_,i)=>drawTutorial(n,()=>i)[0])).toEqual(expected);
    for(const m of [10,13,14,15,16,26]){
      const ids=Array.from({length:60},(_,i)=>draw(m,n,lcg(i+1))).flat();
      expect(ids.some(id=>CAPTAIN_BANNED.includes(id)),m+"关 "+n+"人").toBe(true);
    }
  }
});
it("船长比较任务：10关船长必须转交，不能直接领；14关跳过不能领的船长",()=>{
  const a=table(10,[4,79]);const c=a.cap,q=(c+1)%4;
  expect(move(a,c,"yes","")).toBe(false);
  expect(move(a,c,"offer","")).toBe(true);
  expect(move(a,q,"yes","")).toBe(true);
  expect(a.objectives).toEqual([[q,4],[q,79]]);
  expect(a.early).toBe(true);
  const b=table(14,[6,79]);
  expect(move(b,(b.cap+1)%4,"no","")).toBe(true);
  expect(move(b,(b.cap+2)%4,"no","")).toBe(true);
  const last=(b.cap+3)%4;
  expect(view(b,last).forced).toBe(true);
  expect(move(b,last,"no","")).toBe(false);
  expect(move(b,last,"yes","")).toBe(true);
  expect(b.objectives.every(o=>o[0]===last)).toBe(true);
});
it("26关两志愿者：只有比较船长任务时由两名非船长领取；混合任务船长只拿合法牌",()=>{
  const a=table(26,[4,5]);const c=a.cap;
  expect(move(a,(c+1)%4,"no","")).toBe(true);
  expect(view(a,(c+2)%4).forced).toBe(true);
  expect(move(a,(c+2)%4,"yes","")).toBe(true);
  expect(move(a,(c+3)%4,"yes","")).toBe(true);
  expect(a.phase).toBe("share");
  expect(a.owners).toEqual([(c+2)%4,(c+3)%4]);
  const b=table(26,[4,16]);
  expect(move(b,(b.cap+1)%4,"yes","")).toBe(true);
  expect(move(b,(b.cap+2)%4,"no","")).toBe(true);
  expect(move(b,(b.cap+3)%4,"no","")).toBe(true);
  expect(move(b,b.cap,"yes","")).toBe(true);
  expect(b.owners).toContain(b.cap);
  expect(move(b,b.cap,"take","4")).toBe(false);
  expect(move(b,b.cap,"take","16")).toBe(true);
  expect(move(b,(b.cap+1)%4,"take","4")).toBe(true);
});
/** 实际合法的完整出牌历史给出一组数学见证，任何证明器都不能误判成必败。
 * 保留船长、顺时针、跳过船长、志愿者、自由领牌容量约束，不把未知手牌当作抽取依据。
 */
it("实际合法胜墩历史中同时达成的任务不会被错误替换",()=>{
  let checks=0;
  for(const n of [3,4,5] as const)for(let seed=1;seed<=18;seed++){
    const r=lcg(seed),d=mix(r),hands=Array.from({length:n},(_,p)=>d.filter((_,i)=>i%n===p)),cap=hands.findIndex(h=>h.includes("s4"));
    const tricks: [number,string][][]=[];let turn=cap;
    const point=(c:string,lead:string)=>c[0]==="s"?10+Number(c[1]):c[0]===lead[0]?Number(c[1]):0;
    while(hands.every(h=>h.length)){
      const trick: [number,string][]=[];
      for(let i=0;i<n;i++){
        const p=(turn+i)%n,h=hands[p],follow=i?h.filter(c=>c[0]===trick[0][1][0]):h,legal=follow.length?follow:h,c=legal[r(legal.length)];
        h.splice(h.indexOf(c),1);trick.push([p,c]);
      }
      turn=trick.reduce((a,b)=>point(b[1],trick[0][1])>point(a[1],trick[0][1])?b:a)[0];tricks.push(trick);
    }
    const won=Array.from({length:n},(_,p)=>tricks.filter(t=>t.reduce((a,b)=>point(b[1],t[0][1])>point(a[1],t[0][1])?b:a)[0]===p).length);
    const valid=Array.from({length:n},(_,p)=>catalog.map(c=>c.id).filter(id=>(p!==cap||!CAPTAIN_BANNED.includes(id))&&judge(id,p,{n,cap,tricks,forecast:won[p]})[0]===1));
    const seats=Array.from({length:n},(_,i)=>(cap+i)%n),a=(cap+1)%n,b=(cap+2)%n;
    const assignments: [Alloc,number[]][]=[
      ["one",[a,a,a]],["captain",[cap,cap,cap]],["ask",[a,b,a,b]],["ask",[cap,a,cap,a]],
      ["turns",seats],["turns",[...seats,...seats.slice(0,2)]],["skip",seats.slice(1)],["skip",[...seats.slice(1),a]],["hardest",seats],["free",[a,a,b,cap,a]],
    ];
    for(const [mode,order] of assignments){
      const taken:number[]=[];
      for(const p of order){
        let choices=valid[p].filter(id=>!taken.includes(id));
        if(mode==="hardest"&&taken.length)choices=choices.filter(id=>CAPTAIN_BANNED.includes(id)||difficulty(id,n)<=difficulty(taken[0],n));
        if(!choices.length)break;taken.push(choices[r(choices.length)]);
      }
      if(taken.length!==order.length)continue;
      expect(proveAssignment(taken,n,mode),mode+" "+n+" "+seed+" "+taken.join()).not.toBe("impossible");
      expect(conflict(taken,n,mode)).toBe(-1);checks++;
    }
  }
  expect(checks).toBeGreaterThan(300);
  for(const n of [3,4,5] as const){
    expect(draw(32,n,lcg(41))).toEqual([74,88,85,80]);
    expect(proveAssignment([74,88,85,80],n,"turns")).not.toBe("impossible");
  }
});
it("官方仅能回顾最近一墩；较早墩的牌面数值不再发送",()=>{
  const t=deal(4,deck);
  t.history=[{winner:1,winningRank:7,colorTotal:12,hasSubmarine:false},{winner:0,winningRank:5,colorTotal:18,hasSubmarine:false}];
  t.tricks=[[[1,"p7"],[2,"p1"],[3,"g2"],[0,"b2"]],[[0,"y5"],[1,"y4"],[2,"p3"],[3,"g6"]]];
  const v=view(t,0);
  expect(v.history).toEqual([{winner:1},{winner:0}]);
  expect(v.lastTrick).toEqual(t.tricks[1]);
  expect(JSON.stringify(v.history)).not.toContain("winningRank");
});
it("三人高关抽任务不能卡住服务器：这几个种子曾要算四五秒",()=>{
  const lcg=(s:number)=>(k:number)=>(s=(Math.imul(s,1664525)+1013904223)>>>0)%k;
  expect(draw(31,3,lcg(1355))).toEqual([85,8,22,91,93,53,33]);
  const t=performance.now();
  expect(draw(31,3,lcg(1823))).toEqual([94,4,18,43,26,85,12,22,30,95]);
  expect(draw(28,3,lcg(9569))).toEqual([56,85,50,12,20,15]);
  expect(performance.now()-t).toBeLessThan(2500);
});
