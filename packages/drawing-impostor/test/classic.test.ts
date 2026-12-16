import { describe, expect, it } from "vitest";
import { advance, approve, DEFAULT_RULES, legalSize, matchView, putBallot, roundOf, startMatch, visibleHint, living, customPrompt, type Match, type Prompt } from "../src/rules.ts";
import { appendInk, emptyPage, visibleOps, type InkAction } from "../src/ink.ts";
import { parsePromptDeck, TEST_DECK } from "../../../apps/server/src/di-deck.ts";

const H = 20_000;
const people = (n: number) => Array.from({ length: n }, (_, i) => ({ id: "p" + i, name: "画师" + i, style: i }));
const cap = [0,0,0,1,1,2,2,3,3,3,3,3,3];
const make = (n = 6, count = 1, deck = TEST_DECK, seed = 7) => startMatch(people(n), { ...DEFAULT_RULES, impostors: count }, deck, seed, "match-A", H);
const advanceDeadline = (m: Match) => expect(advance(m, m.until!)).toBe(true);
const pick = (m: Match, from: string, to: string|null, lock = true) => putBallot(m, from, to, lock, m.since + 500);
const findRole = (m: Match, role: "crew" | "impostor") => living(m).filter(p => m.actors[p]!.role === role);

describe("3–12 人独立画室 / 开局配置、完整状态机", () => {
  for (let players = 3; players <= 12; players++) {
    for (let impostors = 0; impostors <= 4; impostors++) {
      const allowed = impostors > 0 && impostors <= cap[players]!;
      it(players + " 人 / " + impostors + " 内鬼：" + (allowed ? "完整局" : "拒绝"), () => {
        expect(legalSize(players, impostors)).toBe(allowed);
        if (!allowed) { expect(() => make(players, impostors)).toThrow(); return; }
        const m = make(players, impostors);
        expect(new Set(m.order).size).toBe(players);
        expect(findRole(m, "impostor")).toHaveLength(impostors);
        expect(m.phase).toBe("ROLE");
        expect(advance(m, H + 1)).toBe(false);
        advanceDeadline(m);
        expect(m.phase).toBe("DRAW");
        for (let rounds = 0; rounds < 4; rounds++) {
          advanceDeadline(m);
          expect(m.phase).toBe("VOTE");
          const target = findRole(m, "impostor")[0]!;
          for (const id of living(m)) pick(m, id, id === target ? null : target);
          expect(advance(m, m.since + 600)).toBe(true);
          expect(m.phase).toBe("DAY");
          if (findRole(m, "impostor").length === 0) {
            advanceDeadline(m);
            expect(m.phase).toBe("RESULT");
            expect(m.winner).toBe("crew");
            expect(advance(m, 999_999)).toBe(false);
            return;
          }
          advanceDeadline(m);
          expect(m.phase).toBe("NIGHT");
          const crew = findRole(m, "crew")[0]!;
          for (const id of findRole(m, "impostor")) pick(m, id, crew);
          advanceDeadline(m);
          expect(m.phase).toBe("DAWN");
          expect(m.actors[crew]?.out).toMatchObject({ method: "night", round: rounds + 1 });
          advanceDeadline(m);
          expect(m.phase).toBe("DRAW");
        }
        throw Error("应在四轮之内完成");
      });
    }
  }
  it("少于三或大于十二不能开始，参与者 ID 唯一", () => {
    expect(legalSize(2,1)).toBe(false);
    expect(legalSize(13,1)).toBe(false);
    expect(() => startMatch([people(3)[0]!,...people(3).slice(0,2)], DEFAULT_RULES, TEST_DECK, 1,"m",H)).toThrow(/重复/);
  });
  it("两轮空票没有死锁；下一轮换题，最后平局", () => {
    const m = make();
    advanceDeadline(m);
    for (let r = 0; r < 2; r++) {
      advanceDeadline(m); advanceDeadline(m); advanceDeadline(m); advanceDeadline(m); advanceDeadline(m);
    }
    expect(m.winner).toBe("draw");
    expect(m.phase).toBe("RESULT");
    expect(new Set(m.records.map(r => r.prompt.text)).size).toBe(2);
  });
  it("夜间完成后达到半数立即结束，不再开画", () => {
    const m = make(3);
    advanceDeadline(m); advanceDeadline(m); advanceDeadline(m); advanceDeadline(m);
    pick(m, findRole(m, "impostor")[0]!, findRole(m,"crew")[0]!);
    advanceDeadline(m);
    expect(m.phase).toBe("DAWN");
    expect(m.winner).toBe("impostor");
    advanceDeadline(m);
    expect(m.phase).toBe("RESULT");
    expect(m.records).toHaveLength(1);
  });
});
describe("投票与私有视图", () => {
  it("白天与夜间在截止毫秒即锁定，不能趁定时器轮询改票", () => {
    const m = make(6, 2);
    advanceDeadline(m); advanceDeadline(m);
    putBallot(m, "p0", "p1", false, m.until! - 1);
    expect(() => putBallot(m, "p0", "p2", true, m.until!)).toThrow(/截止/);
    expect(() => putBallot(m, "p2", "p1", true, m.until! + 1)).toThrow(/截止/);
    advanceDeadline(m);
    expect(roundOf(m).day).toMatchObject({ reason: "threshold", counts: { p1: 1 } });
    advanceDeadline(m);
    const [a,b] = findRole(m, "impostor"), [x,y] = findRole(m, "crew");
    putBallot(m, a!, x!, false, m.until! - 1);
    expect(() => putBallot(m, a!, y!, true, m.until!)).toThrow(/截止/);
    expect(() => putBallot(m, b!, y!, true, m.until! + 1)).toThrow(/截止/);
    advanceDeadline(m);
    expect(roundOf(m).night?.seat).toBe(x);
  });
  it("预选到点生效，重复确认幂等，不允许锁票后更改", () => {
    const m = make(4);
    advanceDeadline(m); advanceDeadline(m);
    pick(m, "p0", "p1", false);
    pick(m, "p2", "p1");
    pick(m, "p2", "p1");
    expect(() => pick(m, "p2", "p3")).toThrow(/不能更改/);
    expect(() => pick(m, "p3", "p3")).toThrow();
    expect(matchView(m, "p3", m.since).selected).toBeNull();
    expect(matchView(m, "p3", m.since).voted).toBe(1);
    advanceDeadline(m);
    expect(roundOf(m).day).toMatchObject({ seat: "p1", counts: { p1: 2 }, skips: 2 });
  });
  it("同票无人出，夜里同票按局内固定种子只淘汰一位", () => {
    const m = make(6, 2);
    advanceDeadline(m); advanceDeadline(m);
    pick(m, "p0", "p1"); pick(m, "p2", "p1"); pick(m, "p1", "p0"); pick(m, "p3", "p0");
    pick(m, "p4", "p2"); pick(m, "p5", null);
    advanceDeadline(m);
    expect(roundOf(m).day).toMatchObject({ seat: null, reason: "tie", counts: { p0: 2, p1: 2, p2: 1 }, skips: 1 });
    advanceDeadline(m);
    const [a,b] = findRole(m,"impostor"), [x,y] = findRole(m,"crew"), before = living(m).length;
    expect(() => pick(m, x!, y!)).toThrow();
    expect(() => pick(m, a!, b!)).toThrow();
    pick(m,a!,x!);pick(m,b!,y!);
    expect(matchView(m,x!,m.since).selected).toBeNull();
    advanceDeadline(m);
    expect([x,y]).toContain(roundOf(m).night?.seat);
    expect(roundOf(m).night?.counts).toBeUndefined();
    expect(living(m)).toHaveLength(before-1);
  });
  it("1 票是最低阈值之下，观众/后台超时不能投票", () => {
    const m = make(5);
    advanceDeadline(m); advanceDeadline(m);
    pick(m,"p0","p1");
    expect(() => pick(m,"late","p1")).toThrow();
    advanceDeadline(m);
    expect(roundOf(m).day?.reason).toBe("threshold");
    expect(() => pick(m,"p0","p1")).toThrow();
  });
  it("默认赛末亮身份；独立选项可在淘汰时亮身份", () => {
    for (const reveal of ["end","immediate"] as const) {
      const m = make(6, 2); m.rules.reveal = reveal;
      advanceDeadline(m); advanceDeadline(m);
      const id = findRole(m,"crew")[0]!;
      for (const from of living(m).filter(p=>p!==id)) pick(m,from,id);
      advanceDeadline(m);
      const out = matchView(m,"p0",m.since).actors.find(a=>a.id===id);
      expect(out?.role).toBe(reveal === "immediate" ? "crew" : undefined);
    }
  });
  it("不把真题、作者、全牌库、未露字、他人票或身份送给活内鬼/游客", () => {
    const m = make(8,2), [fake, other] = findRole(m,"impostor"), crew = findRole(m,"crew")[0]!;
    const r = roundOf(m);
    const f = matchView(m,fake!,H), guest = matchView(m,null,H), h = matchView(m,crew,H);
    expect(f.prompt).toBeNull();expect(guest.prompt).toBeNull();
    expect(h.prompt).toBe(r.prompt.text);
    for (const v of [f, guest]) {
      expect(JSON.stringify(v)).not.toContain(r.prompt.text);
      expect(JSON.stringify(v)).not.toContain('"author"');
      expect(JSON.stringify(v)).not.toContain('"deck"');
      expect(v.actors.filter(a => a.role)).toHaveLength(0);
      expect(v.replays).toEqual([]);
    }
    expect(f.team).toEqual([other]); expect(h.team).toEqual([]);
    approve(m,crew); advanceDeadline(m);
    const q = [0,.40,.72].map(fr => visibleHint(m,m.since + fr * m.rules.draw * 1000));
    expect(q[0]?.some((g,i)=>g&&g!==q[2]?.[i])).toBe(false);
    expect(q[2]?.filter(Boolean).length).toBeLessThan(Array.from(r.prompt.text).length);
  });
  it("自己写的题不能发给活着的内鬼；错误题库不加载", () => {
    const deck = TEST_DECK.concat(people(6).map((p,i) => customPrompt("拿着气球的" + "甲乙丙丁戊己"[i],p.id)));
    const m = startMatch(people(6),{...DEFAULT_RULES,prompts:"friends"},deck,7,"x",H);
    expect(m.actors[roundOf(m).prompt.author!]?.role).toBe("crew");
    expect(parsePromptDeck(TEST_DECK)).toHaveLength(TEST_DECK.length);
    expect(() => parsePromptDeck(TEST_DECK.map((x,i) => i ? x : {...x,reveals:[[0],[1],[0,1]]}))).toThrow();
    expect(() => customPrompt("a abc","p")).toThrow();
  });
});
describe("纸张中继与按笔撤销", () => {
  const s: InkAction = { id:"a", type:"stroke", stroke:"base", part:0, done:false, pen:"brush", width:9, color:"#805aee", points:[[320,320]] };
  it("逐块按序绘制，重发幂等，撤整个笔画，不撤最后一小段", () => {
    const page = emptyPage();
    appendInk(page,s,10);
    const twice = appendInk(page,s,11);
    expect(twice.accepted).toBe(false);
    expect(page.revision).toBe(1);
    expect(() => appendInk(page,{...s,id:"z",part:4},12)).toThrow();
    appendInk(page,{...s,id:"b",part:1,points:[[420,420]],done:true},20);
    const edit = appendInk(page,{type:"undo",id:"c"},30);
    expect(edit.ink.at).toBe(30);
    expect(visibleOps(page.ops)).toEqual([]);
  });
  it("输入边界、颜料、橡皮、可逆清空、空末块", () => {
    const page = emptyPage();
    expect(() => appendInk(page,{...s,points:[[2000,5]]},10)).toThrow();
    expect(() => appendInk(page,{...s,color:"rgb(1,2,3)"},10)).toThrow();
    appendInk(page,s,10);
    appendInk(page,{...s,id:"a1",part:1,points:[],done:true},11);
    appendInk(page,{...s,id:"b",stroke:"er",pen:"eraser",done:true},15);
    appendInk(page,{id:"c",type:"fill",point:[100,100],color:"#ffffff"},20);
    appendInk(page,{id:"d",type:"clear"},21);
    expect(visibleOps(page.ops)).toHaveLength(0);
    appendInk(page,{id:"e",type:"undo"},22);
    expect(visibleOps(page.ops)).toHaveLength(4);
  });
});
