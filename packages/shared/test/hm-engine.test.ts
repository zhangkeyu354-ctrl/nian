import {describe,it,expect} from 'vitest';
import {HM_CARDS,HM_CELLS,HM_NEIGHBORS,cellIndex,canStack,canSettle,createHm,applyHm,scorePlayer,soloSuns,riverLength,
  type HmPlayer,BLUE,GRAY,BROWN,GREEN,YELLOW,RED} from '../src/hm/engine.ts';
import {hmBotTurn} from '../src/hm/bot.ts';

const seeded=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/2**32;};
const blank=():HmPlayer=>({seatId:'p',board:HM_CELLS.map(()=>[]),cube:HM_CELLS.map(()=>null),held:[],done:[],spiritOffer:[],spiritId:null,turns:0});
const at=(q:number,r:number)=>{const i=cellIndex(q,r);if(i<0) throw new Error('off board '+q+','+r);return i;};

describe('版图与卡牌数据',()=>{
  it('23 格，列 5/4/5/4/5，邻接对称',()=>{
    expect(HM_CELLS.length).toBe(23);
    HM_NEIGHBORS.forEach((ns,i)=>ns.forEach(n=>expect(HM_NEIGHBORS[n]).toContain(i)));
  });
  it('32 动物 + 10 自然之灵，白鹳灵为勘误后的版本',()=>{
    expect(HM_CARDS.filter(c=>!c.spirit).length).toBe(32);
    expect(HM_CARDS.filter(c=>c.spirit).length).toBe(10);
    for(const c of HM_CARDS) expect(c.pattern.filter(([q,r])=>q===0&&r===0).length).toBe(1);
  });
  it('标记总数 120',()=>{const s=createHm(['a','b'],{side:'A',spirits:false},seeded(1));
    expect(s.bag.length+s.central.flat().length).toBe(120);});
});

describe('堆叠规则（规则书 p.4）',()=>{
  it.each([
    [[],BLUE,true],[[BLUE],GRAY,false],[[GRAY],GRAY,true],[[GRAY,GRAY],GRAY,true],[[GRAY,GRAY,GRAY],GRAY,false],
    [[BROWN],BROWN,true],[[BROWN,BROWN],BROWN,false],[[BROWN],GREEN,true],[[BROWN,BROWN],GREEN,true],[[GREEN],GREEN,false],
    [[RED],RED,true],[[BROWN],RED,true],[[GRAY],RED,true],[[GRAY,GRAY],RED,false],[[RED,RED],RED,false],[[YELLOW],YELLOW,false],
  ])('%j + %i → %s',(st,c,ok)=>expect(canStack(st as number[],c as number)).toBe(ok));
});

describe('计分',()=>{
  it('树 1/3/7，孤立的山 0 分',()=>{const p=blank();
    p.board[at(0,0)]=[GREEN];p.board[at(0,2)]=[BROWN,GREEN];p.board[at(0,4)]=[BROWN,BROWN,GREEN];
    p.board[at(4,0)]=[GRAY,GRAY,GRAY];
    const s=scorePlayer(p,'A');expect(s.trees).toBe(11);expect(s.mountains).toBe(0);});
  it('相邻的山都计分',()=>{const p=blank();p.board[at(2,0)]=[GRAY];p.board[at(2,1)]=[GRAY,GRAY,GRAY];
    expect(scorePlayer(p,'A').mountains).toBe(8);});
  it('田：每组 ≥2 格 5 分，大片也只算一次',()=>{const p=blank();
    [at(0,0),at(0,1),at(0,2),at(0,3)].forEach(i=>p.board[i]=[YELLOW]);p.board[at(4,2)]=[YELLOW];
    expect(scorePlayer(p,'A').fields).toBe(5);});
  it('建筑：周围至少 3 种颜色才 5 分',()=>{const p=blank();const c=at(2,1);p.board[c]=[BROWN,RED];
    const ns=HM_NEIGHBORS[c];p.board[ns[0]]=[BLUE];p.board[ns[1]]=[YELLOW];
    expect(scorePlayer(p,'A').buildings).toBe(0);
    p.board[ns[2]]=[RED];expect(scorePlayer(p,'A').buildings).toBe(5);});
  it('单个红色不是建筑',()=>{const p=blank();const c=at(2,1);p.board[c]=[RED];
    HM_NEIGHBORS[c].forEach((n,k)=>p.board[n]=[[BLUE],[YELLOW],[GREEN]][k%3]);expect(scorePlayer(p,'A').buildings).toBe(0);});
  it('A 面河流：按两端最短路径长度，0/2/5/8/11/15，超过 6 每格 +4',()=>{const p=blank();
    for(let r=0;r<5;r++) p.board[at(0,r)]=[BLUE];
    expect(riverLength(HM_CELLS.map((_,i)=>i).filter(i=>p.board[i][0]===BLUE))).toBe(5);
    expect(scorePlayer(p,'A').water).toBe(11);
    [at(1,3),at(2,3),at(3,2)].forEach(i=>p.board[i]=[BLUE]); // (0,3)-(1,3) 相邻形成捷径：最短路径 7 格
    expect(scorePlayer(p,'A').water).toBe(15+4);});
  it('B 面岛屿：每块被水隔开的陆地 5 分，至少 1 个',()=>{const p=blank();
    expect(scorePlayer(p,'B').water).toBe(5);
    for(let r=-1;r<4;r++) p.board[at(2,r)]=[BLUE];
    expect(scorePlayer(p,'B').water).toBe(10);});
  it('动物卡按最上面空出的格子计分，没放为 0',()=>{const p=blank();
    p.held=[{id:22,placed:2},{id:30,placed:0}];expect(scorePlayer(p,'A').animals).toBe(HM_CARDS[22].points[1]);});
  it('白鹳灵：每组 ≥2 个相连建筑 6 分（勘误）',()=>{const p=blank();const stork=HM_CARDS.find(c=>c.en==='Stork Spirit')!.id;
    p.spiritId=stork;p.cube[at(4,0)]=stork;p.board[at(1,0)]=[GRAY,RED];p.board[at(1,1)]=[BROWN,RED];
    expect(scorePlayer(p,'A').spirit).toBe(6);});
  it('自然之灵方块没放下则不计分',()=>{const p=blank();p.spiritId=HM_CARDS.find(c=>c.en==='Turtle Spirit')!.id;p.board[0]=[BLUE];
    expect(scorePlayer(p,'A').spirit).toBe(0);});
  it('单人太阳：分数档 + A 面 1 + 不用自然之灵 2',()=>{
    expect(soloSuns({total:95} as never,'A',null,false)).toBe(3+1+2);
    expect(soloSuns({total:39} as never,'B',HM_CARDS.find(c=>c.en==='Owl Spirit')!.id,true)).toBe(0);
    expect(soloSuns({total:160} as never,'B',HM_CARDS.find(c=>c.en==='Lion Spirit')!.id,true)).toBe(9);});
});

describe('放动物',()=>{
  const fennec=HM_CARDS.find(c=>c.en==='Fennec Fox')!.id;
  it('耳廓狐：灰-灰-黄一直线，方块在远端灰上；可旋转',()=>{const p=blank();
    p.board[at(0,0)]=[GRAY];p.board[at(1,0)]=[GRAY];p.board[at(2,0)]=[YELLOW];
    expect(canSettle(p,fennec,at(0,0))).toBe(true);expect(canSettle(p,fennec,at(1,0))).toBe(false);
    const q=blank();q.board[at(2,2)]=[GRAY];q.board[at(2,1)]=[GRAY];q.board[at(2,0)]=[YELLOW];
    expect(canSettle(q,fennec,at(2,2))).toBe(true);});
  it('高度必须完全一致',()=>{const p=blank();p.board[at(0,0)]=[GRAY,GRAY];p.board[at(1,0)]=[GRAY];p.board[at(2,0)]=[YELLOW];
    expect(canSettle(p,fennec,at(0,0))).toBe(false);});
  it('已有方块的格子不能再放标记或方块',()=>{const s=createHm(['a'],{side:'A',spirits:false},seeded(3));
    const p=s.players[0];p.cube[0]=1;expect(canSettle(p,fennec,0)).toBe(false);});
});

describe('回合流程',()=>{
  it('必须先拿标记，全部放下才能结束；撤回回到回合开始',()=>{
    let s=createHm(['a','b'],{side:'A',spirits:false},seeded(5));const me=s.players[s.active].seatId;
    expect(()=>applyHm(s,me,{type:'end'})).toThrow();
    s=applyHm(s,me,{type:'take',group:0});expect(()=>applyHm(s,me,{type:'end'})).toThrow();
    s=applyHm(s,me,{type:'draft',slot:0});expect(()=>applyHm(s,me,{type:'draft',slot:1})).toThrow('每回合只能拿 1 张');
    const back=applyHm(s,me,{type:'undo'});expect(back.central[0].length).toBe(3);expect(back.players[back.active].held.length).toBe(0);
    expect(()=>applyHm(s,s.players[(s.active+1)%2].seatId,{type:'take',group:1})).toThrow('还没轮到你');
  });
  it('开启自然之灵时第一回合必须先选',()=>{let s=createHm(['a'],{side:'A',spirits:true},seeded(9));
    expect(()=>applyHm(s,'a',{type:'take',group:0})).toThrow();s=applyHm(s,'a',{type:'spirit',pick:1});
    expect(s.players[0].held.length).toBe(1);});
  it.each([1,2,3,4])('%i 人机器人完整对局：正常结束、人人回合数相同、标记守恒',(n)=>{
    for(let seed=1;seed<=6;seed++){const rng=seeded(seed*31+n);
      let s=createHm(Array.from({length:n},(_,i)=>'p'+i),{side:seed%2?'A':'B',spirits:seed%3===0},rng);
      for(let t=0;t<200&&s.phase==='playing';t++){const next=hmBotTurn(s,rng);expect(next).not.toBeNull();s=next!;}
      expect(s.phase).toBe('ended');
      const turns=s.players.map(p=>p.turns);expect(new Set(turns).size).toBe(1);
      const onBoards=s.players.reduce((t,p)=>t+p.board.flat().length,0);
      expect(onBoards+s.bag.length+s.central.flat().length).toBeLessThanOrEqual(120);
      if(n>1) expect(onBoards+s.bag.length+s.central.flat().length).toBe(120);
      expect(s.results!.every(r=>r.total===r.landscape+r.animals+r.spirit)).toBe(true);
      expect(s.winners.length).toBeGreaterThan(0);
      if(n===1) expect(typeof s.results![0].suns).toBe('number');
    }
  },60_000);
});
