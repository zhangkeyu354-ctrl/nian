/** 独立规则回归。数据来源：Libellud Pulse 多语言规则第2页；Crescendo pp4–12；
 * Hobby Japan https://hobbyjapan.co.jp/game/?p=21744；01 律动正面、保护区03/04/05。
 * 运行：npx vitest run packages/shared/test/hm-expansion-contracts.test.ts
 * 所有对局采用固定种子，只用于测试，不改在线房间的随机数。 */
import { describe, it, expect } from 'vitest';
import { applyHm, createHm, viewHm, boardCells, adjacentCells, card, cardCapacity, cardBand, isSprite, isDry,
  canPlaceToken, canSettle, openSlots, scorePlayer, soloSuns, SANCTUARIES, HM_CARDS,
  type HmAction, type HmConfig, type HmState, type HmPlayer, type HmSide } from '../src/hm/engine.ts';
import { hmBotStep } from '../src/hm/bot.ts';
const rng=(n:number)=>()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
const mk=(side:HmSide='A',rest:Partial<HmConfig>={},n=1,seed=107)=>createHm(
  Array.from({length:n},(_,i)=>'s'+i),{side,spirits:false,...rest},rng(seed));
const go=(s:HmState,a:HmAction)=>applyHm(s,s.players[s.active].seatId,a,rng(111));
const get=(s:HmState)=>s.players[s.active];
const at=(side:HmSide,q:number,r:number)=>boardCells(side).findIndex(x=>x.q===q&&x.r===r);
const mid=(side:HmSide)=>adjacentCells(side).findIndex(n=>n.length===6);
const initCells=Array.from({length:5},(_,q)=>Array.from({length:5-q%2},(_,j)=>({q,r:j-Math.floor(q/2)}))).flat();
const cols=(id:number[])=>id.slice().sort((a,b)=>a-b);
const tags=(p:HmPlayer)=>(p.sanctuaries??[]);
const pulse=[[6,13],[7,16],[4,10,17],[5,11],[3,10,16],[4,8,15],[4,9,16],[7,16],[5,13],[5,12]];
type Pattern=[number,number,number[]][];
function rotate(p:Pattern):Pattern{return p.map(([q,r,s])=>[-r,q+r,s]);}
function reflect(p:Pattern):Pattern{return p.map(([q,r,s])=>[r,q,s]);}
function exact(st:number[]|undefined,need:number[]){return st!=null&&st.length===need.length&&need.every((c,i)=>
  c===0?[2,3,6].includes(st[i]):c===st[i]);}
function matches(p:HmPlayer,pat:Pattern,side:HmSide,origin:number){
  const c=boardCells(side)[origin];return pat.every(([q,r,st])=>exact(p.board[at(side,c.q+q,c.r+r)],st));}
function originFor(pat:Pattern,side:HmSide='A'){return boardCells(side).findIndex(c=>pat.every(([q,r])=>at(side,c.q+q,c.r+r)>=0));}
function put(p:HmPlayer,pat:Pattern,i:number,side:HmSide='A'){
  const c=boardCells(side)[i];for(const [q,r,st] of pat)p.board[at(side,q+c.q,r+c.r)]=st.map(k=>k===0?2:k);}
const sc=(p:HmPlayer,side:HmSide='A')=>scorePlayer(p,side);
describe('与实物无关的旧存档与规则隔离',()=>{
  it('A/B 的 23 格轴坐标、次序、编号和六邻接完全不变',()=>{
    for(const side of ['A','B'] as const){
      expect(boardCells(side)).toEqual(initCells);
      expect(adjacentCells(side)).toEqual(initCells.map(c=>[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]].map(([q,r])=>
        initCells.findIndex(x=>x.q===c.q+q&&x.r===c.r+r)).filter(i=>i>=0)));
    }
  });
  it('旧 JSON 不含四开关和玩家 side 仍可继续，默认不发扩展组件',()=>{
    const s=mk('B',{},2);for(const k of ['pulse','trex','sanctuaries','sprites'] as const) delete s.config[k];
    for(const p of s.players){delete p.side;delete p.sprites;delete p.sanctuaries;}
    const plain=JSON.parse(JSON.stringify(s)) as HmState;const ids=[...plain.deck,...plain.display.filter((x):x is number=>x!==null)];
    expect(cols(ids)).toEqual(Array.from({length:32},(_,i)=>i));
    expect(go(plain,{type:'take',group:0}).turn.hand).toHaveLength(3);
    expect(()=>go(plain,{type:'sanctuary',slot:0})).toThrow();
    expect(plain.players.every(p=>!p.spiritOffer.length)).toBe(true);
  });
  it('基础42张逐一核对：镜像/6种旋转、所有落点，不因开启律动增加落点',()=>{
    for(const h of HM_CARDS){let pat:Pattern=h.pattern;
      for(let j=0;j<6;j++,pat=rotate(pat))for(const placed of [pat,reflect(pat)]){
        const origin=originFor(placed);expect(origin).toBeGreaterThanOrEqual(0);
        const p=get(mk('A',{pulse:true}));put(p,placed,origin);
        let reference:Pattern=h.pattern;
        const allowed=new Set<number>();for(let r=0;r<6;r++,reference=rotate(reference)){
          p.board.forEach((_,i)=>{if(matches(p,reference,'A',i))allowed.add(i);});
        }
        expect(p.board.map((_,i)=>i).filter(i=>canSettle(p,h.id,i)),h.zh).toEqual([...allowed].sort((a,b)=>a-b));
      }
    }
  },30000);
  it('律动独立混入十张，三格、橙块锚点、实拍分数梯和镜像匹配正确',()=>{
    const s=mk('A',{pulse:true},2);expect(cols([...s.deck,...s.display.filter((x):x is number=>x!=null)])).toEqual([
      ...Array.from({length:32},(_,i)=>i),...pulse.map((_,i)=>100+i)]);
    pulse.forEach((v,i)=>{const id=100+i,c=card(id);expect(c.points).toEqual(v);expect(c.pattern).toHaveLength(3);
      expect(c.pattern.filter(([q,r])=>q===0&&r===0)).toHaveLength(1);expect(cardBand(id)).toBeGreaterThan(0);
      let pat=reflect(c.pattern);for(let j=0;j<6;j++,pat=rotate(pat)){const p=get(mk('A',{pulse:true}));
        const anchor=originFor(pat);expect(anchor).toBeGreaterThanOrEqual(0);put(p,pat,anchor);expect(canSettle(p,id,anchor)).toBe(true);}
    });
  });
});
describe('霸王龙自然之灵：白方块是起点、不计为动物',()=>{
  it('原图：直线两侧三灰和棕棕绿，中间单黄得白方块；单人额外太阳 0',()=>{
    const c=card(42),stacks=c.pattern.map(x=>x[2]);expect(stacks).toContainEqual([2,2,2]);expect(stacks).toContainEqual([3,3,4]);
    expect(c.pattern.find(([q,r])=>q===0&&r===0)?.[2]).toEqual([5]);const ends=c.pattern.filter(([q,r])=>q!==0||r!==0);
    expect(ends[0][0]+ends[1][0]).toBe(0);expect(ends[0][1]+ends[1][1]).toBe(0);
    const p=get(mk());expect(soloSuns(sc(p),'B',42,true)).toBe(0);
  });
  // 一组三角有环、另外一支分叉；右下远点与白方块及第一组都不相连。
  const root=at('A',1,1), near=at('A',2,1), second=at('A',3,1), fork=at('A',2,2), far=at('A',0,4);
  it.each([
    ['未放下',false,[near,second],0],['独居',true,[],0],['间隔两步',true,[near,second],4],
    ['分叉/环各计一次',true,[near,second,fork],6],['不连的另一组',true,[near,second,far,at('A',1,3)],4],
  ] as [string,boolean,number[],number][])('%s',(_,settled,cells,expected)=>{
    const p=get(mk());p.spiritId=42;if(settled)p.cube[root]=42;for(const i of cells)p.cube[i]=0;expect(sc(p).trex).toBe(expected);
  });
});
describe('C/D 个人版图',()=>{
  it('C 面有内孔且不可占；同建筑三色=0，四色=8',()=>{
    const cs=boardCells('C');const ns=adjacentCells('C');expect(new Set(cs.map(c=>c.q+','+c.r)).size).toBe(cs.length);
    const dirs=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];let holes=0;
    for(let q=Math.min(...cs.map(c=>c.q));q<=Math.max(...cs.map(c=>c.q));q++)for(let r=Math.min(...cs.map(c=>c.r));r<=Math.max(...cs.map(c=>c.r));r++){
      if(at('C',q,r)<0&&dirs.every(([x,y])=>at('C',q+x,r+y)>=0))holes++;
    }expect(holes).toBe(1);const p=get(mk('C'));const i=ns.findIndex(n=>n.length>=4);p.board[i]=[3,6];
    ns[i].slice(0,3).forEach((n,j)=>p.board[n]=[[1],[2],[3]][j]);expect(sc(p,'C').buildings).toBe(0);
    p.board[ns[i][3]]=[6];expect(sc(p,'C').buildings).toBe(8);
    expect(canPlaceToken(p,2,cs.length)).toBe(false);
  });
  it('D 面纯干的连田=0；混合连片有一个普通黄格就整片6；与水相邻后树得2/4/9',()=>{
    const p=get(mk('D'));const ns=adjacentCells('D');
    const d=p.board.findIndex((_,i)=>isDry(p,i)&&ns[i].some(j=>!isDry(p,j)));
    expect(d).toBeGreaterThanOrEqual(0);const n=ns[d].find(i=>!isDry(p,i))!;
    p.board[d]=[5];expect(sc(p,'D').fields).toBe(0);p.board[n]=[5];expect(sc(p,'D').fields).toBe(6);
    const dry=p.board.findIndex((_,i)=>isDry(p,i)&&ns[i].some(j=>isDry(p,j)));expect(dry).toBeGreaterThanOrEqual(0);
    const q=get(mk('D'));q.board[dry]=[5];q.board[ns[dry].find(j=>isDry(q,j))!]=[5];expect(sc(q,'D').fields).toBe(0);
    for(const [stack,score] of [[[4],2],[[3,4],4],[[3,3,4],9]] as [number[],number][]){
      const b=get(mk('D'));b.board[d]=stack;expect(sc(b,'D').trees).toBe(0);b.board[n]=[1];
      expect(isDry(b,d)).toBe(false);expect(sc(b,'D').trees).toBe(score);
    }
  });
});

describe('保护区：供应补牌时机、建造、入住、计分',()=>{
  const ids=SANCTUARIES.map(t=>t.id);
  function pickIce(){const tile=SANCTUARIES.find(t=>t.stack.join('')==='2211')!;
    const s=mk('A',{sanctuaries:true,sprites:true});expect(tile).toBeDefined();s.sanctuaryMarket=[tile.id,null,null];
    return {tile,s:go(s,{type:'sanctuary',slot:0})};}
  it('十面配对各两种色（以03实拍顺序）、四标记；初始公开3，隐藏其余7',()=>{
    expect(ids).toHaveLength(10);expect(new Set(ids).size).toBe(10);
    const pairs=[[6,5],[1,2],[1,5],[4,2],[4,6],[4,1],[5,4],[2,5],[2,6],[6,1]];
    expect(SANCTUARIES.map(t=>cols(Array.from(t.colors)).join())).toEqual(pairs.map(x=>cols(x).join()));
    for(const t of SANCTUARIES)expect(t.stack).toHaveLength(4);
    const s=mk('A',{sanctuaries:true});expect((s.sanctuaryMarket??[]).filter(x=>x!=null)).toHaveLength(3);
    expect(s.sanctuaryDeck).toHaveLength(7);expect(viewHm(s,'s0')).not.toHaveProperty('sanctuaryDeck');
  });
  it('可与拿动物并行；同回合不可重复领，含进行中保护区共四格',()=>{
    let s=mk('A',{sanctuaries:true});s=go(s,{type:'draft',slot:0});const initial=s.sanctuaryMarket!.slice();
    s=go(s,{type:'sanctuary',slot:1});expect(openSlots(get(s))).toBe(2);expect(s.sanctuaryMarket).toEqual([initial[0],null,initial[2]]);
    s=go(s,{type:'take',group:0});expect(()=>go(s,{type:'sanctuary',slot:2})).toThrow();
    while(s.turn.hand.length){let cell=get(s).board.findIndex(st=>!st.length);s=go(s,{type:'place',hand:0,cell});}
    s=go(s,{type:'end'});expect(s.sanctuaryMarket![1]).toBe(initial[0]);expect(s.sanctuaryMarket!.filter(x=>x!=null)).toHaveLength(3);
    get(s).held=[{id:0,placed:0},{id:1,placed:0},{id:2,placed:0}];expect(openSlots(get(s))).toBe(4);
    expect(()=>go(s,{type:'draft',slot:0})).toThrow();expect(()=>go(s,{type:'sanctuary',slot:1})).toThrow();
  });
  it('冰瀑：首次特殊叠法绑定一个位置；不能在第二个山上重复绑定；完成释放卡位；不再加木片',()=>{
    let {s}=pickIce();const i=mid('A'),j=adjacentCells('A')[i][0];get(s).board[i]=[2,2];get(s).board[j]=[2,2];
    s.turn.hand=[1,1];s=go(s,{type:'place',hand:0,cell:i});expect(tags(get(s))[0]).toMatchObject({cell:i,complete:false});
    expect(canPlaceToken(get(s),1,j)).toBe(false);expect(openSlots(get(s))).toBe(1);
    s=go(s,{type:'place',hand:0,cell:i});expect(tags(get(s))[0].complete).toBe(true);expect(openSlots(get(s))).toBe(0);
    for(let c=1;c<=6;c++)expect(canPlaceToken(get(s),c,i)).toBe(false);
  });
  it('只有同色动物卡的最后一块能入住；容纳多个，不接纳自然之灵或精灵，不要求原动物地形',()=>{
    let {s,tile}=pickIce();const p=get(s),i=mid('A');p.board[i]=Array.from(tile.stack);
    p.sanctuaries=[{id:tile.id,cell:i,complete:true,cubes:[]}];const matching=HM_CARDS.filter(c=>!c.spirit&&tile.colors.some(x=>x===cardBand(c.id)));
    const wrong=HM_CARDS.find(c=>!c.spirit&&!tile.colors.some(x=>x===cardBand(c.id)))!;
    p.held=[{id:matching[0].id,placed:0},{id:wrong.id,placed:cardCapacity(wrong.id)-1},{id:42,placed:0},{id:110,placed:1}];
    for(const h of p.held)expect(canSettle(p,h.id,i)).toBe(false);
    p.held[0].placed=cardCapacity(matching[0].id)-1;
    s=go(s,{type:'settle',card:matching[0].id,cell:i});get(s).held=[{id:matching[1].id,placed:cardCapacity(matching[1].id)-1}];
    s=go(s,{type:'settle',card:matching[1].id,cell:i});
    expect(tags(get(s))[0].cubes).toEqual([matching[0].id,matching[1].id]);expect(sc(get(s)).cubes).toBe(2);
  });
  it('顶层相邻每格+3；已建和在建都不接入河；邻居建筑仍计其顶色',()=>{
    let {s,tile}=pickIce();const p=get(s),i=mid('A'),ns=adjacentCells('A')[i];p.board[i]=Array.from(tile.stack);
    p.sanctuaries=[{id:tile.id,cell:i,complete:true,cubes:[]}];p.board[ns[0]]=[1];p.board[ns[3]]=[1];p.board[ns[1]]=[2,6];
    expect(sc(p).sanctuaries).toBe(6);expect(sc(p).water).toBe(0);p.sanctuaries[0].complete=false;expect(sc(p).sanctuaries).toBe(0);expect(sc(p).water).toBe(0);
    for(const k of ns)p.board[k]=[];const b=ns[0];p.board[b]=[3,6];const nbs=adjacentCells('A')[b].filter(n=>n!==i);
    p.board[nbs[0]]=[2];p.board[nbs[1]]=[5];expect(sc(p).buildings).toBe(5);
  });
});
describe('精灵：两块、共享顺序和独立计分',()=>{
  it('加入10张两格卡并代替拿动物；独占、共居、禁双精灵；放完才释放名额',()=>{
    const initial=mk('A',{sprites:true});const deck=[...initial.deck,...initial.display];expect(deck.filter(x=>x!=null&&isSprite(x))).toHaveLength(10);
    const id=deck.find((x):x is number=>x!=null&&isSprite(x))!;initial.display[0]=id;
    let s=go(initial,{type:'draft',slot:0});expect(()=>go(s,{type:'draft',slot:1})).toThrow();
    const pat=card(id).pattern;expect(pat).toHaveLength(2);expect(cardCapacity(id)).toBe(2);let i=originFor(pat);put(get(s),pat,i);
    s=go(s,{type:'settle',card:id,cell:i});expect(openSlots(get(s))).toBe(1);expect(sc(get(s)).sprites).toBe(2);
    expect(canSettle(get(s),id,i)).toBe(false);expect(canPlaceToken(get(s),1,i)).toBe(false);
    const second=boardCells('A').findIndex((c,idx)=>idx!==i&&pat.every(([q,r])=>{const n=at('A',c.q+q,c.r+r);return n>=0&&!get(s).board[n].length;}));
    expect(second).toBeGreaterThanOrEqual(0);put(get(s),pat,second);get(s).cube[second]=0;
    s=go(s,{type:'settle',card:id,cell:second});expect(openSlots(get(s))).toBe(0);expect(sc(get(s)).sprites).toBe(7);
    get(s).cube[i]=32;expect(sc(get(s)).sprites).toBe(10);expect(sc(get(s)).animals).toBe(0);
  });
  it('动物/自然之灵入住已放精灵的格，独居2变共居5，不改动物计分',()=>{
    for(const id of [0,32]){
      let s=mk('A',{sprites:true});const p=get(s);p.held.push({id,placed:0});if(id===32)p.spiritId=id;
      const pat=card(id).pattern,center=originFor(pat);put(p,pat,center);p.sprites![center]=110;expect(sc(p).sprites).toBe(2);
      s=go(s,{type:'settle',card:id,cell:center});expect(get(s).cube[center]).toBe(id);expect(sc(get(s)).sprites).toBe(5);
    }
  });
});
const mods:[string,HmConfig][]=[
  ['A+律动',{side:'A',spirits:false,pulse:true}],
  ['D+保护区+精灵',{side:'D',spirits:false,sanctuaries:true,sprites:true}],
  ['C+全开',{side:'C',spirits:true,pulse:true,trex:true,sanctuaries:true,sprites:true}],
  ['A+仅霸王龙开关',{side:'A',spirits:false,trex:true}],
];
describe('组合对局，使用真实人机走至计分（非伪造结算）',()=>{
  for(const [name,config] of mods)for(const n of [1,2,3,4])it(name+' / '+n+'人',()=>{
    const random=rng(502+n);let s=createHm(Array.from({length:n},(_,i)=>'s'+i),config,random);
    let steps=0;while(s.phase==='playing'&&steps++<900){
      const a=hmBotStep(s,random);s=applyHm(s,s.players[s.active].seatId,a,random);
    }
    expect(steps).toBeLessThan(900);expect(s.phase).toBe('ended');expect(s.results).toHaveLength(n);expect(s.winners.length).toBeGreaterThan(0);
    for(const p of s.players){expect(openSlots(p)).toBeLessThanOrEqual(4);expect(p.turns).toBe(s.players[0].turns);
      const r=s.results!.find(x=>x.seatId===p.seatId)!;expect(r.total).toBe(r.trees+r.water+r.fields+r.buildings+r.mountains+r.animals+r.spirit+r.sanctuaries+r.sprites+r.trex);}
    console.info('[扩展整局]',name,n+'人',steps+'动作',s.players[0].turns+'轮',s.results!.map(r=>r.total).join('/'));
  },90000);
});

it('跨扩展通则合读：按所在格连接，保护区上的多枚橙方块分别计一次（非单独官方联合范例）',()=>{
  const p=get(mk('A',{trex:true,sanctuaries:true}));
  const start=at('A',1,1),tile=at('A',2,1),far=at('A',3,1);
  p.spiritId=42;p.cube[start]=42;
  p.board[tile]=[2,2,1,1];p.sanctuaries=[{id:1,cell:tile,complete:true,cubes:[0,1]}];
  p.cube[far]=2;
  expect(sc(p).trex).toBe(6);
  p.sanctuaries[0].cubes=[];
  expect(sc(p).trex).toBe(0);
});

it('D×保护区验收候选：两种灌溉口径的有差/无差示例（非发行方联合裁定，见核对表）',()=>{
  const p=get(mk('D',{sanctuaries:true})),ns=adjacentCells('D');
  const dry=p.board.findIndex((_,i)=>isDry(p,i)&&ns[i].length>=2),[ice,water]=ns[dry];
  p.board[dry]=[3,4];p.board[ice]=[2,2,1,1];p.sanctuaries=[{id:1,cell:ice,complete:true,cubes:[]}];
  // 只对此单树样例计算另一读法；不会将蓝顶保护区计入河流，也不改变实战引擎。
  const blueTopVariant=()=>ns[dry].some(n=>p.board[n].at(-1)===1)?4:0;
  expect(isDry(p,dry)).toBe(true);expect([sc(p,'D').trees,blueTopVariant()]).toEqual([0,4]);
  p.board[water]=[1];expect(isDry(p,dry)).toBe(false);expect([sc(p,'D').trees,blueTopVariant()]).toEqual([4,4]);
});
it('新模块和 C/D 版图无额外太阳；A 原版专属版图加成照旧',()=>{
  const points=sc(get(mk()));
  expect(soloSuns(points,'A',42,true)).toBe(1);
  for(const side of ['B','C','D'] as const)expect(soloSuns(points,side,42,true)).toBe(0);
});
