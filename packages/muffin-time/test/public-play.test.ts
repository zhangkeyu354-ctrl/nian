import {it,expect} from "vitest";
import {CARDS} from "../src/cards.ts";
import {setup,apply,viewFor,type Play, type State} from "../src/engine.ts";
import {responseContext,targetLine} from "../../../apps/web/src/mt/public-play.ts";
const id = (k:string) => CARDS.findIndex(c => c.id===k);
const who = (i:number) => ["桃子","小熊","我"][i];
const game = () => setup(3, {packs:["BASE","KS","PIE","RAINBOW"],live:false},()=>0,0,0);
const p = (key:string, patch:Partial<Play>={}):Play => ({id:1,c:id(key),d:id(key),by:0,kind:CARDS[id(key)].kind,to:-1,to2:-1,v:0,cs:[],m:[],hits:[],off:false,over:null,home:"heap",extra:[],twice:false,pass:[],...patch});
const name = (q:Play) => targetLine(q,{n:3,host:1,plays:[q]},who);
it("只看当前公开对象，分清单目标、双目标、全桌与无目标",()=>{
  expect(name(p("BASE-033",{to:1,hits:[{k:"steal",w:1,t:0,n:2}]}))).toBe("指定：小熊");
  expect(name(p("BASE-113",{to:1,to2:2}))).toBe("指定：小熊从我手里抽牌");
  expect(name(p("BASE-042",{hits:[0,1,2].map(w=>({k:"drop",w,n:3}))}))).toBe("效果对象：所有玩家");
  expect(name(p("BASE-091",{hits:[{k:"do",f:"turnabout",w:0}]}))).toContain("没有指定玩家");
  expect(name(p("BASE-102",{hits:[{k:"do",f:"lemon",w:0}]}))).toContain("未指定玩家");
  expect(name(p("BASE-051",{to:1,v:1}))).toBe("对象：桃子自己");
  expect(name(p("BASE-033",{to:1,hits:[{k:"steal",w:2,t:0,n:2}]}))).toContain("当前效果对象：我");
});
it("同一张行动牌上叠两层反击，显示正在回应的玩家与最初对象",()=>{
 const a=p("BASE-033",{to:1}), b=p("BASE-013",{id:2,by:1,over:1}), c=p("BASE-060",{id:3,by:2,over:2});
 const text=responseContext(c,{n:3,host:0,plays:[a,b,c]},who).prior!;
 expect(text).toContain("正在回应小熊"); expect(text).toContain("最初：桃子"); expect(text).toContain("指定：小熊");
});
it("服务器投递的牌身份仅限公开牌，点选送出的手牌不传给对手或旁观者；重连相同",()=>{
 const s=game(), move=id("BASE-094"), hidden=[id("BASE-048"),id("BASE-043")], counter=id("BASE-013"), trap=id("BASE-029");
 s.hands=[[move,...hidden],[counter],[]];s.traps[1]=[{c:trap}];s.deck=s.deck.filter(i => ![move,...hidden,counter,trap].includes(i));
 apply(s,0,{type:"PLAY",c:move,to:2,cs:hidden},()=>0);
 for(const viewer of [1,2,-1]) {const v=viewFor(s,viewer), reload=viewFor(JSON.parse(JSON.stringify(s)) as State,viewer);
 expect(v).toEqual(reload); expect(v.plays[0].cs).toEqual([]);expect(v.plays[0].c).toBe(move);expect(v.hands[0]).toBeNull();
 if(viewer!==1) expect(v.traps[1]).toEqual([null]); expect(v.news.find(n=>n.k==="play")).toMatchObject({c:move,by:0,t:2});}
 expect(s.plays[0].cs).toEqual(hidden); expect(viewFor(s,0).plays[0].cs).toEqual(hidden);
});
