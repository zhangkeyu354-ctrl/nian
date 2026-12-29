import { describe, expect, it } from "vitest";
import { createJX, reduceJX, viewForJX, timeoutJX, TOPIC_CARDS, ADVANCED_CARDS, type JXState, type JXCommand } from "../src/index.ts";
const names = ["甲","乙","丙","丁"];
type Action<T> = T extends unknown ? Omit<T, "seat" | "seq"> : never;
const act = (s: JXState, seat: number, a: Action<JXCommand>) => reduceJX(s, { ...a, seat, seq: s.seq[seat]+1 } as JXCommand);
const vote = (s: JXState, seat: number, index: number) => act(s, seat, { type:"TOPIC_VOTE", index, cardId:s.card!.id });
describe("全桌选题", () => {
  for(const mode of ["standard","mixed","advanced"] as const) it(mode + "：每次十题、原始卡片无重复", () => {
    const avoid = [...TOPIC_CARDS.slice(0,25),...ADVANCED_CARDS.slice(0,15)].map(c=>c.id);
    let s = createJX(names, { seed:72, topicMode:mode, topicBallot:true, avoid });
    for(let t=0;t<3;t++) {
      expect(new Set(s.card!.topics).size).toBe(10);
      expect(s.card!.sourceIds).toHaveLength(4);
      expect(s.card!.sourceIds!.some(id=>avoid.includes(id))).toBe(false);
      const pool = (mode === "standard" ? TOPIC_CARDS : mode === "advanced" ? ADVANCED_CARDS : [...TOPIC_CARDS,...ADVANCED_CARDS]).flatMap(c=>c.topics);
      expect(s.card!.topics.every(x=>pool.includes(x))).toBe(true);
      expect(() => act(s,s.firstPlayer,{type:"CHOOSE_TOPIC",index:0})).toThrow();
      expect(() => act(s,s.firstPlayer,{type:"REDRAW_TOPIC"})).toThrow();
      const chosen = s.card!.topics[9];
      s=vote(s,0,8); s=vote(s,0,9);
      expect(viewForJX(s,0)).toMatchObject({topicVote:9,topicVoted:1});
      expect(viewForJX(s,1)).toMatchObject({topicVote:null,topicVoted:1});
      expect(viewForJX(s,1)).not.toHaveProperty("topicVotes");
      expect(() => act(s,1,{type:"TOPIC_VOTE",index:9,cardId:"stale"})).toThrow();
      expect(() => vote(s,1,10)).toThrow();
      for (const seat of [1,2,3]) s=vote(s,seat,seat===3?4:9);
      expect(s.phase).toBe("WRITE"); expect(s.topics[t]).toBe(chosen);
      for(let p=0;p<4;p++) s=act(s,p,{type:"SUBMIT",answers:[0,1,2].map(k=>({cell:t*3+k,text:"词"+p+t+k}))});
    }
    expect(s.phase).toBe("CALL"); expect(new Set(s.usedCards).size).toBe(12);
  });
  it("同票只从并列最高中抽选；无人投票照常出题；相同存档可重放",()=>{
    const first=createJX(names,{seed:17,topicBallot:true}); const empty=timeoutJX(first);
    expect(first.card!.topics).toContain(empty.topics[0]); expect(empty.phase).toBe("WRITE");
    expect(timeoutJX(structuredClone(first))).toEqual(empty);
    const split=vote(vote(first,1,7),2,8);
    const selected=timeoutJX(split); expect([first.card!.topics[7],first.card!.topics[8]]).toContain(selected.topics[0]);
    expect(timeoutJX(JSON.parse(JSON.stringify(split)))).toEqual(selected);
    const classic=createJX(names,{seed:17}); expect(classic.card!.topics).toHaveLength(3);
    expect(()=>vote(classic,1,1)).toThrow();
  });
});
describe("同义答案严格过半",()=>{
 function setup(n:number, old=false) {
   let s=createJX(Array.from({length:n},(_,i)=>"座位"+i),{seed:17});
   s.phase="CALL"; s.card=null; s.active=0; s.boards=s.players.map((_,p)=>Array.from({length:9},(_,i)=>({text:i===0&&p===0?"可乐":i===0&&p===1?"可口可乐":"甲"+i+p,topic:0,mark:"open",star:false})));
   if(old) delete s.manualBallot;
   s=act(s,0,{type:"CALL",cell:0}); s=act(s,1,{type:"CLAIM",cell:0});
   for(let i=2;i<n;i++)s=act(s,i,{type:"CLAIM",cell:null});
   expect(s.call!.awaitConfirm).toBe(true);
   return timeoutJX(s);
 }
 it.each([4,5,6,7,8])("%i 人：本人不能投、弃权不算赞成、票不够即不计分",n=>{
   const st=setup(n), seats=st.players.map((_,i)=>i).filter(i=>i!==1);
   expect(st.phase).toBe("VOTE");
   expect(()=>act(st,1,{type:"VOTE",target:1,ok:true})).toThrow();
   expect(()=>act(st,0,{type:"VOTE",target:1,ok:"yes" as never})).toThrow();
   let s=st;
   for (const i of seats.slice(0,Math.floor(seats.length/2))) s=act(s,i,{type:"VOTE",target:1,ok:true});
   const fail=timeoutJX(s); expect(fail.boards[0][0]!.mark).toBe("cross"); expect(fail.boards[1][0]!.mark).toBe("open");
   s=act(s,seats[Math.floor(seats.length/2)],{type:"VOTE",target:1,ok:true});
   const win=timeoutJX(s); expect(win.boards[1][0]).toMatchObject({mark:"circle",star:true});
 });
 it("旧存档不更改已开局判例",()=>{const old=setup(4,true);expect(old.phase).toBe("CALL");expect(old.boards[1][0]).toMatchObject({mark:"circle",star:true})});
});
