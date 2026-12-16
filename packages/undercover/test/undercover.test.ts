import { describe, expect, it } from "vitest";
import { applyUc, lobby, privateView, startUc, tickUc, type UcState } from "../src/engine.ts";
import { UC_SPECIAL_THEMES, type UcTheme, type UcAction } from "../src/protocol.ts";
import { UC_WORDS, UC_SPECIAL_WORDS, chooseUnusedRedraw, chooseWord, wordPool } from "../src/words.ts";

const ids=["one","two","three","four","five","six","seven","eight"];
const pair=UC_WORDS[0];
const start=(white:boolean,n=5)=>startUc(lobby({white,theme:"mixed"}),ids.slice(0,n),pair,0,k=>k-1);
const turn=(s:UcState,id:string,action:object)=>applyUc(s,id,{...action,match:s.match,round:s.round,step:s.step} as UcAction,0,id===s.ids[0]);
const timeout=(s:UcState)=>expect(tickUc(s,s.deadline!)).toBe(true);
const toVote=(s:UcState)=>{if(s.phase==="deal")timeout(s);while(s.phase==="clue")timeout(s);expect(s.phase).toBe("vote");};
const remove=(s:UcState,target:string)=>{
  const next=s.candidates.find(id=>id!==target)||s.alive.find(id=>id!==target)!;
  for(const voter of [...s.alive])turn(s,voter,{type:"VOTE",target:voter===target?next:target});
  expect(s.reveal?.eliminated).toBe(target);
};
describe("Undercover authoritative rounds",()=>{
  it("ships 187 approved server-only pairs, excluding the fourteen whiteboard-ineligible pairs only from whiteboard",()=>{
    const all=[...UC_WORDS,...UC_SPECIAL_WORDS];
    expect(UC_WORDS).toHaveLength(116);
    expect(UC_SPECIAL_WORDS).toHaveLength(71);
    expect(new Set(all.map(p=>p.id)).size).toBe(187);
    expect(new Set(all.map(p=>[p.a,p.b].sort().join("|"))).size).toBe(187);
    const excluded=all.filter(p=>!p.whiteboardEligible);
    expect(excluded.map(p=>p.id)).toEqual(["UC008","UC023","UC042","UC052","UC070","UC098","UC100","UC106","UC109","UF016","UF026","UF044","UF048","UF058"]);
    for(const pair of excluded){
      const used=wordPool(pair.theme).filter(x=>x.id!==pair.id).map(x=>x.id);
      expect(chooseWord(pair.theme,used,()=>0).pair.id).toBe(pair.id);
      expect(chooseUnusedRedraw(pair.theme,used,null,()=>0)?.id).toBe(pair.id);
      expect(chooseWord(pair.theme,used,()=>0,true).pair.whiteboardEligible).toBe(true);
      expect(chooseUnusedRedraw(pair.theme,used,null,()=>0,true)).toBeNull();
    }
  });
  it("keeps every specialty opt-in and never repeats a pair before the selected pool is depleted",()=>{
    expect(wordPool("mixed")).toBe(UC_WORDS);
    expect(wordPool("tableChaos" as UcTheme)).toEqual([]);
    const rejected=[
      ["语音外放","忘关麦"],["网名撞车","头像撞车"],["已读不回","秒回表情包"],["群发祝福","红包发错"],
      ["翻旧照片","翻旧聊天"],["开错滤镜","开错摄像头"],["主线任务","支线任务"],["掷骰掉地上","洗牌洗飞了"],
      ["作弊被抓","剧透被抓"],["跟熟人组队","匹配路人"],["最后一块披萨","最后一口奶茶"],["抢座位","抢零食"],["输后复盘","赛前放狠话"],
    ].map(p=>p.sort().join("|"));
    expect([...UC_WORDS,...UC_SPECIAL_WORDS].some(p=>rejected.includes([p.a,p.b].sort().join("|")))).toBe(false);
    for(const theme of Object.keys(UC_SPECIAL_THEMES) as UcTheme[]){
      for(const white of [false,true]){
        const bank=wordPool(theme,white);
        expect(bank.length).toBeGreaterThan(1);
        let used=[UC_WORDS[0].id as string];
        const picks:string[]=[];
        for(const _ of bank){const pick=chooseWord(theme,used,()=>0,white);picks.push(pick.pair.id);used=pick.used;}
        expect(new Set(picks)).toEqual(new Set(bank.map(p=>p.id)));
        const refill=chooseWord(theme,used,()=>0,white);
        expect(refill.pair.id).not.toBe(picks.at(-1));
        expect(refill.used).toContain(UC_WORDS[0].id);
      }
    }
  });
  it("validates player counts, shuffles roles and conceals views",()=>{
    expect(()=>start(true,4)).toThrow(/5 人/);
    expect(start(false,4).alive).toHaveLength(4);
    const s=start(true,8);
    expect(Object.values(s.roles).sort()).toEqual(["civilian","civilian","civilian","civilian","civilian","undercover","undercover","white"]);
    expect(privateView(s,null)).toEqual({mine:null,myVote:null,whiteGuesser:null,outcome:null});
    expect(privateView(s,"one").mine).toEqual({word:s.undercover,white:false});
    expect(privateView(s,"three").mine).toEqual({word:null,white:true});
    expect(privateView(s,"four").mine).toEqual({word:s.civilian,white:false});
  });
  it("accepts clues only in order, prevents raw own word, and fences stale steps",()=>{
    const s=start(true);
    for(const p of s.alive)turn(s,p,{type:"READY"});
    expect(s.order[0]).toBe("one");
    expect(()=>turn(s,"two",{type:"CLUE",text:"经常见到"})).toThrow(/轮到/);
    expect(()=>turn(s,"one",{type:"CLUE",text:s.undercover})).toThrow(/密词/);
    const stale={match:s.match,round:s.round,step:s.step,type:"CLUE",text:"很常见" as string} as const;
    turn(s,"one",stale);
    expect(()=>applyUc(s,"two",stale,0,false)).toThrow(/推进/);
    expect(s.clues[0]).toEqual({id:"one",text:"很常见"});
    timeout(s);
    expect(s.cursor).toBe(2);
  });
  it("keeps earlier rounds' clues so later rounds can look back",()=>{
    const s=start(false,6);timeout(s);
    const first=s.order[0];turn(s,first,{type:"CLUE",text:"很常见"});
    toVote(s);
    const civilian=s.alive.find(id=>s.roles[id]==="civilian")!;
    remove(s,civilian);timeout(s);
    expect(s.phase).toBe("clue");expect(s.round).toBe(2);expect(s.clues).toEqual([]);
    expect(s.pastClues).toHaveLength(1);
    expect(s.pastClues![0].round).toBe(1);
    expect(s.pastClues![0].clues).toHaveLength(6);
    expect(s.pastClues![0].clues[0]).toEqual({id:first,text:"很常见"});
    expect(startUc(s,ids.slice(0,6),pair,0,k=>k-1).pastClues).toEqual([]);
  });
  it("hides individual votes, rejects double and self vote, and resolves one runoff without random elimination",()=>{
    const s=start(false,4);toVote(s);
    expect(()=>turn(s,"one",{type:"VOTE",target:"one"})).toThrow(/其他玩家/);
    turn(s,"one",{type:"VOTE",target:"two"});
    expect(privateView(s,"one").myVote).toBe("two");
    expect(privateView(s,"two").myVote).toBeNull();
    expect(()=>turn(s,"one",{type:"VOTE",target:"three"})).toThrow(/锁定/);
    turn(s,"two",{type:"VOTE",target:"one"});turn(s,"three",{type:"VOTE",target:"one"});turn(s,"four",{type:"VOTE",target:"two"});
    expect(s.reveal?.eliminated).toBeNull();timeout(s);expect(s.candidates).toEqual(["one","two"]);
    turn(s,"one",{type:"VOTE",target:"two"});turn(s,"two",{type:"VOTE",target:"one"});
    turn(s,"three",{type:"VOTE",target:"one"});turn(s,"four",{type:"VOTE",target:"two"});
    timeout(s);expect(s.phase).toBe("clue");expect(s.round).toBe(2);expect(s.alive).toHaveLength(4);expect(s.order[0]).toBe("two");
  });
  it("achieves a civilian win, and only then openly reveals both words",()=>{
    const s=start(false,4);toVote(s);remove(s,"one");
    expect(privateView(s,"two").outcome).toBeNull();
    timeout(s);
    expect(privateView(s,"two").outcome?.winner).toBe("civilian");
    expect(privateView(s,null).outcome?.undercover).toBe(s.undercover);
  });
  it("gives one independent white guess to the eliminated seat, with correct/wrong branches",()=>{
    const s=start(true);toVote(s);remove(s,"two");timeout(s);
    expect(s.phase).toBe("white-guess");expect(privateView(s,"three").whiteGuesser).toBe("two");
    expect(()=>turn(s,"one",{type:"WHITE_GUESS",text:s.civilian})).toThrow(/白板/);
    const wrong=structuredClone(s);
    turn(s,"two",{type:"WHITE_GUESS",text:` ${s.civilian}！`});
    expect(privateView(s,null).outcome?.winner).toBe("white");
    turn(wrong,"two",{type:"WHITE_GUESS",text:wrong.undercover});
    expect(wrong.phase).toBe("clue");expect(wrong.winner).toBeNull();
    expect(privateView(wrong,null).outcome).toBeNull();
  });
  it("lets an offline blank time out and grants undercover parity with distinct roles",()=>{
    const s=start(true);toVote(s);remove(s,"two");timeout(s);
    timeout(s);toVote(s);remove(s,"three");timeout(s);toVote(s);remove(s,"four");timeout(s);
    expect(s.winner).toBe("undercover");expect(s.phase).toBe("finished");
  });
  it("does not count an empty timed-out ballot as a valid elimination",()=>{
    const s=start(false,4);toVote(s);timeout(s);expect(s.reveal?.counts.every(r=>r.votes===0)).toBe(true);
    timeout(s);expect(s.round).toBe(2);expect(s.alive).toHaveLength(4);
  });
});
