import { describe, it, expect } from "vitest";
import { createDD, viewForDD, reduceDD, cardKey, cardOf, wordPackCardIds, CARDS, type WordPack } from "../src/index.ts";
const names = Array.from({length:7}, (_,i)=>"P"+i);
const packs = ["classic","idiom","sayings","slang","mixed"] as const;
describe("秒懂主题词库",()=>{
  it("原卡号保持稳定；105张新增卡全部七题且主写法与旧词库不重复",()=>{
    expect(wordPackCardIds("classic")).toEqual(Array.from({length:344},(_,i)=>i));
    expect(CARDS.length).toBe(449);
    const original = new Set(CARDS.slice(0,344).flatMap(c=>c.words.flatMap(w=>w.forms)));
    const newWords = CARDS.slice(344).flatMap(c=>c.words.map(w=>w.forms[0]));
    expect(newWords).toHaveLength(735);
    expect(new Set(newWords).size).toBe(735);
    expect(newWords.every(w=>!original.has(w)&&w.length<=24)).toBe(true);
    for(const c of CARDS.slice(344)){
      expect(c.words).toHaveLength(7);
      expect(c.words.filter(w=>w.starred)).toHaveLength(1);
    }
    expect(new Set(CARDS.map(c=>cardKey(c.id))).size).toBe(CARDS.length);
  });
  it.each(packs)("7人局 %s 只抽对应题库，备卡充足，家庭模式不选标星", (pack)=>{
    const pool = wordPackCardIds(pack);
    const s = createDD(names,{seed:2027,wordPack:pack,family:true});
    expect(s.deck).toHaveLength(14);
    expect(s.spare.length).toBeGreaterThanOrEqual(14);
    expect([...s.deck,...s.spare].every(id=>pool.includes(id))).toBe(true);
    expect(new Set([...s.deck,...s.spare]).size).toBe(pool.length);
    expect(viewForDD(s,s.guesser).blocked).toEqual([7]);
    const next=reduceDD(s,{type:"PICK",actor:s.guesser,number:1},100);
    expect(viewForDD(next,s.guesser).word).toBeNull();
    expect(viewForDD(next,(s.guesser+1)%7).word).toEqual(cardOf(s.card).words[0].forms);
    const swapped=reduceDD(next,{type:"SWAP",actor:(s.guesser+1)%7},200);
    expect(pool).toContain(swapped.card);
    expect(swapped.card).not.toBe(s.card);
    expect(swapped.phase).toBe("PICK");
  });
  it.each(packs)("同一主题 %s 跨房间避重",pack=>{
    const prev=createDD(names,{seed:123,wordPack:pack});
    const next=createDD(names,{seed:123,wordPack:pack,avoid:prev.deck});
    expect(next.deck.every(id=>!prev.deck.includes(id))).toBe(true);
  });
  it("旧版本无词库字段按经典玩法；随机序列不因新库改变",()=>{
    expect(createDD(names,{seed:42})).toEqual(createDD(names,{seed:42,wordPack:"classic"}));
  });
});

