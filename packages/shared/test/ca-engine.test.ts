import {describe,it,expect} from 'vitest';
import {createGame,publicView,chooseAutoAction,applyAction,validateCatalog,scoreGame,winningSeats,ANIMALS,type Animal,type CaState,type Cell,type Habitat,type CaConfig,type CaPlayer} from '../src/ca/engine.ts';
import {key,neighbor,frontier} from '../src/ca/hex.ts';
import {BASE_CATALOG} from '../src/ca/ca-catalog.ts';
import {majorityBonuses,wildlifeScore,habitatScore} from '../src/ca/scoring.ts';

function seeded(seed:number){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
const letters={bear:'A',elk:'A',salmon:'A',hawk:'A',fox:'A'} as const;
const game=(n=2,seed=137,config:CaConfig={mode:'standard'})=>createGame(Array.from({length:n},(_,i)=>'座'+(i+1)),config,BASE_CATALOG,seeded(seed));
function totals(s:CaState){const tokens=[...s.bag,...s.market.map(p=>p.animal),...s.retiring.animals,...s.players.flatMap(p=>p.board.flatMap(c=>c.animal?[c.animal]:[]))];
 return ANIMALS.map(a=>tokens.filter(t=>t===a).length);}
function fill(n:number,animal:Animal,off=0,r=0){return Array.from({length:n},(_,i)=>cell(i+off,r,animal));}
function cell(q:number,r:number,animal:Animal|null,edgeCode='FFFFFF'):Cell{
 const letters:Record<string,Habitat>={M:'mountain',F:'forest',P:'prairie',W:'wetland',R:'river'};
 return {q,r,animal,rotation:0,tile:{id:q+':'+r,keystone:false,allows:[],edges:Array.from(edgeCode,h=>letters[h]) as Cell['tile']['edges']}};
}
describe('本体真实组件及回合流程',()=>{
 it('缺资料、错边、重复编号不能开正式局；团块内部三格不能挪位',()=>{
   expect(()=>validateCatalog({tiles:[],starters:[]})).toThrow(/清单/);
   let c=structuredClone(BASE_CATALOG);c.tiles[1].id=c.tiles[0].id;expect(()=>validateCatalog(c)).toThrow(/重复/);
   c=structuredClone(BASE_CATALOG);c.tiles[0].edges=['river','prairie','river','prairie','river','prairie'];expect(()=>validateCatalog(c)).toThrow();
   c=structuredClone(BASE_CATALOG);c.starters[0].cells[1].q=0;c.starters[0].cells[1].r=0;expect(()=>validateCatalog(c)).toThrow(/形状/);
 });
 it('每人一块不同起始三联板，每种20枚；牌堆、袋、弃置内容从不出现在公共对象',()=>{
  const s=game(4),v=publicView(s);expect(s.deck).toHaveLength(79);expect(s.bag).toHaveLength(96);
  expect(totals(s)).toEqual([20,20,20,20,20]);expect(new Set(s.players.map(p=>p.board[0].tile.id)).size).toBe(4);
  expect(Object.keys(v).sort()).toEqual(['activeSeatId','canClearTriple','cards','familyMajority','market','mode','phase','players','results','turn','winners'].sort());
  v.market.length=0;expect(s.market.length).toBe(4);
  const g=structuredClone(s);g.bag.reverse();g.deck.reverse();expect(chooseAutoAction(s)).toEqual(chooseAutoAction(g));
 });
 it('异常动作不能更改旧状态；无松果不得跨组；固定种子可重现',()=>{
  const s=game(),before=structuredClone(s),a=chooseAutoAction(s);
  expect(game()).toEqual(s);expect(()=>applyAction(s,'别人',a)).toThrow();
  expect(()=>applyAction(s,s.activeSeatId!,{...a,tokenIndex:(a.tileIndex+1)%4})).toThrow(/自然/);
  for(const invalid of [{...a,q:2000},{...a,q:Infinity},{...a,rotation:6},{...a,q:0,r:0},
   {...a,wildlifeAt:{q:200,r:200}},{...a,tileIndex:-1},{type:'clear-board'}] as never[]){
   expect(()=>applyAction(s,s.activeSeatId!,invalid)).toThrow();
  }
  expect(s).toEqual(before);
 });
 it('旋转 0–5 均可放；相邻不强制拼色；可放原生起始格，即时得松果',()=>{
   const s=game(),player=s.players.find(p=>p.seatId===s.activeSeatId)!,start=player.board[0],p=frontier(player.board)[0];
   s.market[0].animal=start.tile.allows[0];
   for(let r=0;r<6;r++){const next=applyAction(s,s.activeSeatId!,{type:'place',tileIndex:0,tokenIndex:0,...p,rotation:r,wildlifeAt:start},seeded(r));
    const z=next.players.find(p=>p.seatId===player.seatId)!;expect(z.nature).toBe(1);expect(z.board[0].animal).toBe(s.market[0].animal);
    expect(z.board.at(-1)?.rotation).toBe(r);expect(z.board.at(-1)?.animal).toBe(null);}
 });
 it('正常房跨组只补各自原槽；动物可自愿放弃；不能重复占已驻留格',()=>{
   const s=game(),p=s.players.find(p=>p.seatId===s.activeSeatId)!;p.nature=1;
   const a={...chooseAutoAction(s),tileIndex:0,tokenIndex:2,wildlifeAt:null},old=structuredClone(s.market);
   const next=applyAction(s,p.seatId,a,seeded(91));expect(next.players.find(x=>x.seatId===p.seatId)?.nature).toBe(0);
   expect(next.market[1]).toEqual(old[1]);expect(next.market[3]).toEqual(old[3]);
   expect(next.market[2].tile.id).toBe(old[2].tile.id);expect(next.market[0].animal).toBe(old[0].animal);
   p.board[0].animal=p.board[0].tile.allows[0];s.market[2].animal=p.board[0].animal;
   expect(()=>applyAction(s,p.seatId,{...a,wildlifeAt:p.board[0]})).toThrow(/目标格/);
 });
 it('单人跨组：最右剩余板和动物分别淘汰、原有次序右移、从左补两组',()=>{
   const s=game(1),p=s.players[0];p.nature=1;const old=structuredClone(s.market);
   const next=applyAction(s,p.seatId,{...chooseAutoAction(s),tileIndex:3,tokenIndex:0,wildlifeAt:null},seeded(8));
   expect(next.retiring.tiles.map(t=>t.id)).toEqual([old[2].tile.id]);
   expect(next.retiring.animals).toEqual([old[3].animal]);expect(next.market.slice(2).map(p=>p.tile.id)).toEqual([old[0].tile.id,old[1].tile.id]);
   expect(next.market.slice(2).map(p=>p.animal)).toEqual([old[1].animal,old[2].animal]);
 });
 it('三同免费仅一次；动物换新时不抓回本轮刚拿走的枚；四同自动再洗',()=>{
   const s=game();s.market.forEach((p,i)=>p.animal=i<3?'bear':'fox');
   s.bag=['hawk','hawk','hawk','elk','salmon','fox','elk','hawk'];
   const rng=()=>0.0001;const t=applyAction(s,s.activeSeatId!,{type:'clear-triple'},rng);
   expect(t.tripleUsed).toBe(true);expect(t.market.some(p=>p.animal==='bear')).toBe(false);expect(t.bag.filter(a=>a==='bear')).toHaveLength(3);
   expect(()=>applyAction(t,t.activeSeatId!,{type:'clear-triple'})).toThrow();
   const s2=game();s2.players.find(p=>p.seatId===s2.activeSeatId)!.nature=1;
   s2.market.forEach((p,i)=>p.animal=i?'fox':'bear');s2.bag=['fox','salmon','elk','bear','hawk','elk','salmon','hawk','elk'];
   const t2=applyAction(s2,s2.activeSeatId!,{type:'refresh',indices:[0]},rng);
   expect(new Set(t2.market.map(p=>p.animal)).size).toBeGreaterThan(1);expect(t2.tripleUsed).toBe(false);
   expect(t2.players.find(p=>p.seatId===t2.activeSeatId)!.nature).toBe(0);
 });
 it('花松果刷出三同，仍可免费更换；不能无币、重复选或选空',()=>{
   const s=game(),p=s.players.find(p=>p.seatId===s.activeSeatId)!;s.market.forEach((c,i)=>c.animal=['hawk','fox','fox','bear'][i] as Animal);
   expect(()=>applyAction(s,p.seatId,{type:'refresh',indices:[0]})).toThrow(/自然/);
   p.nature=2;expect(()=>applyAction(s,p.seatId,{type:'refresh',indices:[2,2]})).toThrow();
   expect(()=>applyAction(s,p.seatId,{type:'refresh',indices:[]})).toThrow();
   s.bag=['fox','elk','salmon','hawk','bear','elk','salmon'];
   const t=applyAction(s,p.seatId,{type:'refresh',indices:[0]},()=>0);expect(publicView(t).canClearTriple).toBe(true);
   const v=applyAction(t,p.seatId,{type:'clear-triple'},()=>0);expect(v.tripleUsed).toBe(true);
  });
 for(const mode of ['standard','family'] as const)for(const n of [1,2,3,4]){
   it(mode+' '+n+'人，使用完整85+5，真实走完每人20步，守恒并结算',()=>{
     const rng=seeded(100*n+(mode==='family'?11:2));
     let s=createGame(Array.from({length:n},(_,i)=>'玩家'+(i+1)),{mode},BASE_CATALOG,rng);
     for(let i=1;i<=n*20;i++){
       expect(s.phase).toBe('playing');expect(s.turn).toBe(i);expect(s.market.length).toBe(4);
       expect(new Set(s.market.map(p=>p.animal)).size).toBeGreaterThan(1);
       s=applyAction(s,s.activeSeatId!,chooseAutoAction(s),rng);expect(totals(s)).toEqual([20,20,20,20,20]);
     }
     expect(s.phase).toBe('ended');expect(s.activeSeatId).toBe(null);
     expect(s.players.map(p=>p.turns)).toEqual(Array(n).fill(20));
     expect(s.players.every(p=>p.board.length===23&&new Set(p.board.map(key)).size===23)).toBe(true);
     expect(s.results?.length).toBe(n);expect(s.results).toEqual(scoreGame(s.players,s.cards,mode,true));expect(s.winners.length).toBeGreaterThan(0);
     expect(()=>applyAction(s,s.players[0].seatId,{type:'clear-triple'})).toThrow();
     console.log('实跑',mode,n+'人',s.turn+'步',s.results?.map(x=>x.total).join('/'));
   });
 }
});

describe('规则书第9页：实体终盘 Jade（逐格人工转录，不是生成的测试分）',()=>{
 const frames:[number,number,string,Animal|null][]=[
  [1,-1,'RRRPPP',null],[2,-1,'PPFFFP','bear'],
  [0,0,'PPPRRR','hawk'],[1,0,'RPPPRR','bear'],[2,0,'RRRRRR','salmon'],[3,0,'MMRRRM','salmon'],[4,0,'MMMRRR','elk'],[5,0,'RMMMRR','hawk'],
  [-1,1,'PPWWWP','fox'],[0,1,'PMMMPP','fox'],[1,1,'FFFPPP','salmon'],[2,1,'MWWWMM','hawk'],[3,1,'WWWMMM','elk'],[4,1,'MWWWMM','bear'],
  [-1,2,'PPPPPP','elk'],[0,2,'FFPPPF','elk'],[1,2,'WWFFFW','salmon'],[2,2,'FFFWWW','elk'],[3,2,'WWFFFW','bear'],[4,2,'WWWWWW',null],
  [0,3,'FFPPPF',null],[1,3,'FFWWWF','hawk'],[2,3,'FFFFFF','fox']];
 const board=frames.map(([q,r,e,a])=>cell(q,r,a,e));
 it('五动物=11/14/12/11/11，五地形=6/4/7/8/5，逐项比对官方计分册',()=>{
  expect(ANIMALS.map(a=>wildlifeScore(board,a,'A'))).toEqual([11,14,12,11,11]);
  expect(habitatScore(board)).toEqual({mountain:6,forest:4,prairie:7,wetland:8,river:5});
 });
 it('按规则书同桌三个玩家的廊道给 Jade 加2/1/1/3/0，连同两枚自然标记恰得98',()=>{
   const p:CaPlayer={seatId:'Jade',board,nature:2,turns:20};
   const bonus=[[6,5,6],[4,4,4],[7,3,8],[8,7,6],[5,7,7]].map(x=>majorityBonuses(x)[0]);
   expect(bonus).toEqual([2,1,1,3,0]); const base=scoreGame([p],letters,'family',false)[0];
   expect(Object.values(habitatScore(board)).reduce((a,b)=>a+b,0)+ANIMALS.reduce((sum,a)=>sum+wildlifeScore(board,a,'A'),0)+bonus.reduce((a,b)=>a+b,0)+base.nature).toBe(98);
 });
});
