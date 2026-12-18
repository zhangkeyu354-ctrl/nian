import {describe,it,expect} from 'vitest';
import {ANIMALS,LETTERS,type Animal,type Letter,type Cell,type Habitat,type Score,type CaPlayer} from '../src/ca/types.ts';
import {majorityBonuses,scoreGame,winningSeats,wildlifeScore,habitatScore} from '../src/ca/scoring.ts';
import {DIRECTIONS,neighbors} from '../src/ca/hex.ts';
import {CARD_TEXT,FAMILY_TEXT} from '../src/ca/scoring-reference.ts';
const row=(a:Animal,length:number,off=0,r=0)=>Array.from({length},(_,i)=>c(off+i,r,a));
const make=(a:Animal,pts:number[][])=>pts.map(([q,r])=>c(q,r,a));
function c(q:number,r:number,animal:Animal|null):Cell{return {q,r,animal,rotation:0,tile:{id:q+','+r,keystone:true,edges:Array(6).fill('forest') as Cell['tile']['edges'],allows:[animal??'bear']}};}
function testScore(a:Animal,l:Letter,board:Cell[],expected:number){
 expect(wildlifeScore(board,a,l)).toBe(expected);
 // Turning a whole pattern cannot alter an animal score; changing array order cannot alter best packing.
 let rotated=board;
 for(let step=0;step<6;step++){rotated=rotated.map(x=>({...x,q:-x.r,r:x.q+x.r})).reverse();
 expect(wildlifeScore(rotated,a,l)).toBe(expected);}
 const mirror=board.map(x=>({...x,q:-x.q-x.r}));expect(wildlifeScore(mirror,a,l)).toBe(expected);
}
describe('逐卡：本体20张；六向旋转、镜像、排列不变性',()=>{
 it('熊 A：只收独立对，五对仍是27，不因第五对归零',()=>{
  const pairs=[0,4,8,12,16].flatMap(n=>row('bear',2,n));testScore('bear','A',pairs,27);
  testScore('bear','A',[...pairs,...row('bear',1,2)],27);testScore('bear','A',row('bear',4),0);
 });
 it('熊 B：两团三只得20，一团六只得0',()=>{testScore('bear','B',[...row('bear',3),...row('bear',3,6)],20);testScore('bear','B',row('bear',6),0);});
 it('熊 C：两套1、2、3是真的加六分，不是只加三分',()=>{
  testScore('bear','C',[...row('bear',1,0),...row('bear',2,3),...row('bear',3,7),...row('bear',1,12),...row('bear',2,15),...row('bear',3,19)],36);
 });
 it('熊 D：2/3/4按5/8/13，忽略1或过量的大群',()=>testScore('bear','D',[...row('bear',1),...row('bear',2,3),...row('bear',3,7),...row('bear',4,12),...row('bear',5,19)],26));
 it('鹿 A：直线可拆但不得重算：五连拆4+1，六连拆3+3或4+2',()=>{testScore('elk','A',row('elk',5),15);testScore('elk','A',row('elk',6),18);});
 it('鹿 B：紧密三角与四格小菱形；直列不可按四格小菱形算',()=>{
  testScore('elk','B',make('elk',[[0,0],[1,0],[0,1]]),9);
  testScore('elk','B',make('elk',[[0,0],[1,0],[0,1],[1,1]]),13);
  testScore('elk','B',row('elk',4),10);
 });
 it('鹿 C：七只与另一个独立二只得23+4；八只的一群得28',()=>{
  testScore('elk','C',[...row('elk',7),...row('elk',2,10)],27);
  testScore('elk','C',row('elk',8),28);
 });
 it('鹿 D：同一中心的圈可有间隙；三只互不接触仍得8，完整六只得21',()=>{
   const ring=DIRECTIONS.map(p=>c(p.q,p.r,'elk'));
   testScore('elk','D',[ring[0],ring[2],ring[4]],8);testScore('elk','D',ring,21);
   testScore('elk','D',[c(0,0,'elk'),c(5,0,'elk')],4);
 });
 it('鲑 A：闭合三角也成串；分岔一次排除违规鱼，其他个体仍计',()=>{
   testScore('salmon','A',make('salmon',[[0,0],[1,0],[0,1]]),8);
   testScore('salmon','A',make('salmon',[[0,0],[1,0],[-1,1],[0,-1]]),6);
   testScore('salmon','A',row('salmon',8),25);
 });
 it('鲑 B：各长度与上限逐一核对，包括三只得9',()=>{
  [0,2,4,9,11,17,17].forEach((n,i)=>testScore('salmon','B',row('salmon',i),n));
 });
 it('鲑 C：不足三只无分，3/4/5+得10/12/15',()=>{
  [0,0,0,10,12,15,15].forEach((n,i)=>testScore('salmon','C',row('salmon',i),n));
 });
 it('鲑 D：至少三只；邻居同种可重复，单一邻格碰同群两鱼不重复',()=>{
   testScore('salmon','D',[...row('salmon',2),c(0,1,'bear')],0);
   testScore('salmon','D',[...row('salmon',3),c(0,1,'bear'),c(1,1,'bear')],5);
 });
 it('鹰 A：有邻鹰的整个邻对都不计；满8的孤鹰封顶26',()=>{
   testScore('hawk','A',[c(0,0,'hawk'),c(1,0,'hawk'),c(4,0,'hawk')],2);
   testScore('hawk','A',Array.from({length:9},(_,i)=>c(i*2,0,'hawk')),26);
 });
 it('鹰 B：孤立但没有直线视野不计；一对跨空地可相见',()=>{
   testScore('hawk','B',make('hawk',[[0,0],[3,0],[6,0],[9,1]]),9);
   testScore('hawk','B',make('hawk',[[0,0],[1,0]]),0);
 });
 it('鹰 C：相邻非视线，别的鹰阻断，空地不阻断，单鹰可参与两条视线',()=>{
  testScore('hawk','C',make('hawk',[[0,0],[2,0],[4,0]]),6);
  testScore('hawk','C',make('hawk',[[0,0],[1,0],[3,0]]),3);
 });
 it('鹰 D：一鹰只能计一次；必须取全局最优4+4，而非贪心中间7',()=>{
   testScore('hawk','D',[...make('hawk',[[0,0],[3,0],[6,0],[9,0]]),c(1,0,'bear'),c(4,0,'bear'),c(5,0,'elk'),c(8,0,'bear')],8);
   testScore('hawk','D',[c(0,0,'hawk'),c(5,0,'hawk'),c(1,0,'bear'),c(2,0,'salmon'),c(3,0,'fox'),c(4,0,'elk')],9);
 });
 it('狐 A：狐狸本身不能算一次，邻接的另一只狐狸可计入',()=>{
   testScore('fox','A',[c(0,0,'fox'),c(1,0,'fox')],2);
   testScore('fox','A',[c(0,0,'fox'),...make('bear',[[1,0],[0,1]]),c(-1,1,'hawk'),c(-1,0,'elk'),c(0,-1,'salmon')],4);
 });
 it('狐 B：四只同种只算一对；三种各一对得7，两成员无需挨着',()=>{
  const surround=(a:Animal[])=>[c(0,0,'fox'),...DIRECTIONS.map((p,i)=>c(p.q,p.r,a[i]))];
  testScore('fox','B',surround(['bear','elk','bear','bear','elk','bear']),5);
  testScore('fox','B',surround(['bear','elk','hawk','bear','elk','hawk']),7);
 });
 it('狐 C：只数最多的一种其他动物，无加倍，无狐狸对狐狸加分',()=>{
  testScore('fox','C',[c(0,0,'fox'),c(1,0,'elk'),c(0,1,'elk'),c(-1,1,'salmon')],2);
  testScore('fox','C',[c(0,0,'fox'),c(1,0,'fox')],0);
 });
 it('狐 D：相邻两狐的八个外格去重，四种一对得11，未配成对不计',()=>{
  const f=make('fox',[[0,0],[1,0]]);
  const around=new Map<string,Cell>();for(const x of f)for(const p of neighbors(x)){
    if(f.some(a=>a.q===p.q&&a.r===p.r))continue;around.set(p.q+','+p.r,c(p.q,p.r,null));}
  const animals:Animal[]=['bear','bear','elk','elk','hawk','hawk','salmon','salmon'];
  const b=[...f,...[...around.values()].map((x,i)=>({...x,animal:animals[i]}))];
  testScore('fox','D',b,11); testScore('fox','D',[c(0,0,'fox'),c(0,1,'bear'),c(-1,1,'bear')],0);
 });
 it('家庭只按相连同种群计2/5/9；4只仍9；不套用标准鲑鱼分岔判定',()=>{
  expect(wildlifeScore([...row('hawk',4),...row('hawk',1,7),...row('hawk',2,11)],'hawk','A','family')).toBe(16);
  expect(wildlifeScore(make('salmon',[[0,0],[1,0],[-1,1],[0,-1]]),'salmon','C','family')).toBe(9);
  expect(FAMILY_TEXT).toMatch(/9/);for(const a of ANIMALS)for(const l of LETTERS)expect(CARD_TEXT[a][l].length).toBeGreaterThan(10);
 });
});
describe('地形与结算边界',()=>{
 it('同地形需恰好共用匹配边缘；旋转可以改变连通性',()=>{
  const x=c(0,0,null),y=c(1,0,null);
  x.tile.edges=['forest','forest','forest','river','river','river'];
  y.tile.edges=['forest','forest','forest','river','river','river'];
  expect(habitatScore([x,y]).forest).toBe(1);y.rotation=3;expect(habitatScore([x,y]).forest).toBe(2);
 });
 it.each([
  [[6],[0]],[[7],[2]],[[5,4],[2,0]],[[5,5],[1,1]],
  [[7,6,4],[3,1,0]],[[7,6,6],[3,0,0]],[[7,7,6],[2,2,0]],
  [[8,6,8,7],[2,0,2,0]],[[7,7,7,6],[1,1,1,0]],[[7,7,7,7],[1,1,1,1]],
 ])('各人数栖息地多数与并列：%j', (v,expected)=>expect(majorityBonuses(v)).toEqual(expected));
 it('家庭忽略多数奖励时，保留全部地形、动物分及未用松果；标准不受开关影响',()=>{
  const p:CaPlayer={seatId:'甲',turns:20,nature:2,board:row('elk',7)};
  const cards=Object.fromEntries(ANIMALS.map(a=>[a,'A'])) as Record<Animal,Letter>;
  const on=scoreGame([p],cards,'family',true)[0],off=scoreGame([p],cards,'family',false)[0];
  expect(off.wildlife.elk).toBe(9);expect(off.corridors.forest).toBe(7);expect(off.total).toBe(18);expect(on.total).toBe(20);
  expect(scoreGame([p],cards,'standard',false)[0].majorities.forest).toBe(2);
 });
 it('总分相同按松果数；总分、松果数均同，共同获胜',()=>{
  const score=(seatId:string,total:number,nature:number)=>({seatId,total,nature} as Score);
  expect(winningSeats([score('甲',80,3),score('乙',80,3),score('丙',79,10)])).toEqual(['甲','乙']);
  expect(winningSeats([score('甲',80,2),score('乙',80,3)])).toEqual(['乙']);
 });
});
