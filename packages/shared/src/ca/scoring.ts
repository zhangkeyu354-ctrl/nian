import {ANIMALS,HABITATS,type Animal,type Letter,type Habitat,type Cell,type Point,type CaPlayer,type CaConfig,type Score} from './types.ts';
import {key,neighbor,neighbors,distance,groups,edge} from './hex.ts';

function record<K extends string,T>(keys:readonly K[],fn:(key:K)=>T):Record<K,T>{
  return Object.fromEntries(keys.map(k=>[k,fn(k)])) as Record<K,T>;
}
const sum=(numbers:number[])=>numbers.reduce((n,v)=>n+v,0);
const at=(values:readonly number[],n:number)=>values[Math.min(n,values.length-1)];
const size=(mask:number):number=>{let x=mask,c=0;while(x){x&=x-1;c++;}return c;};
type Pattern={mask:number;points:number};
/** Exact disjoint maximum, not a greedy longest-line/nearest-mate heuristic.
 * A player places at most 20 discs in a normal game. Pick a disc, either skip it
 * or choose any valid formation containing it, then memoize remaining discs. */
function bestDisjoint(n:number,choices:Map<number,number>):number{
  if(n>20) throw Error('动物数量超出本体上限');
  const byDisc:Pattern[][]=Array.from({length:n},()=>[]);
  for(const [mask,points] of choices){
    if(points<=0) continue;
    for(let i=0;i<n;i++) if(mask&(1<<i)) byDisc[i].push({mask,points});
  }
  const cache=new Map<number,number>([[0,0]]);
  function visit(remaining:number):number{
    const saved=cache.get(remaining);
    if(saved!==undefined) return saved;
    const bit=remaining&-remaining, i=31-Math.clz32(bit);
    let best=visit(remaining^bit);
    for(const {mask,points} of byDisc[i]){
      if((mask&remaining)===mask) best=Math.max(best,points+visit(remaining^mask));
    }
    cache.set(remaining,best); return best;
  }
  return visit((1<<n)-1);
}
export function habitatScore(board:Cell[]):Record<Habitat,number>{
  return record(HABITATS,h=>Math.max(0,...groups(board.filter(c=>c.tile.edges.includes(h)),
    (from,d,to)=>edge(from,d)===h&&edge(to,(d+3)%6)===h).map(g=>g.length)));
}
const singles=(board:Cell[],animal:Animal)=>board.filter(c=>c.animal===animal);
function bears(cells:Cell[],letter:Letter):number{
  const lengths=groups(cells).map(g=>g.length),count=(n:number)=>lengths.filter(l=>l===n).length;
  if(letter==='A') return at([0,4,11,19,27],count(2));
  if(letter==='B') return 10*count(3);
  if(letter==='C') return 2*count(1)+5*count(2)+8*count(3)+3*Math.min(count(1),count(2),count(3));
  return 5*count(2)+8*count(3)+13*count(4);
}
function elk(cells:Cell[],letter:Letter):number{
  if(letter==='C') return sum(groups(cells).map(g=>at([0,2,4,7,10,14,18,23,28],g.length)));
  const occupied=new Map(cells.map((c,i)=>[key(c),1<<i])), patterns=new Map<number,number>();
  const points=letter==='D'?[0,2,5,8,12,16,21]:[0,2,5,9,13];
  function add(ps:Point[]){let mask=0;for(const p of ps){const b=occupied.get(key(p));if(!b) return;mask|=b;}
    patterns.set(mask,points[ps.length]);}
  const centers=new Map<string,Point>();
  for(const c of cells){
    add([c]);
    for(let d=0;d<6;d++){
      const a=neighbor(c,d);
      if(letter==='D'){centers.set(key(a),a);continue;}
      const b=neighbor(c,(d+1)%6);
      if(letter==='A'){const line:Point[]=[c];let head:Point=c;
        for(let n=2;n<=4;n++){head=neighbor(head,d);line.push(head);add(line);}
      }else{
        add([c,a]);add([c,a,b]);add([c,a,b,neighbor(a,(d+1)%6)]);
      }
    }
  }
  if(letter==='D'){
    // Designer: partial rings may have holes; the centre need not contain a tile.
    for(const center of centers.values()){
      const all=neighbors(center).reduce((m,p)=>m|(occupied.get(key(p))??0),0);
      for(let sub=all;sub;sub=(sub-1)&all) patterns.set(sub,points[size(sub)]);
    }
  }
  return bestDisjoint(cells.length,patterns);
}
function boundary(boardByKey:Map<string,Cell>,group:Cell[]):Cell[]{
  const own=new Set(group.map(key)), out=new Map<string,Cell>();
  for(const c of group) for(const p of neighbors(c)){
    const k=key(p),n=boardByKey.get(k);if(n?.animal&&!own.has(k)) out.set(k,n);
  }
  return [...out.values()];
}
function salmon(cells:Cell[],letter:Letter,idx:Map<string,Cell>):number{
  // Count neighbours on the ORIGINAL board in one pass. Do not prune sequentially.
  const legal=cells.filter(c=>neighbors(c).filter(p=>idx.get(key(p))?.animal==='salmon').length<=2);
  return sum(groups(legal).map(run=>{
    const n=run.length;
    if(letter==='A') return at([0,2,5,8,12,16,20,25],n);
    if(letter==='B') return at([0,2,4,9,11,17],n);
    if(letter==='C') return at([0,0,0,10,12,15],n);
    return n<3?0:n+boundary(idx,run).filter(c=>c.animal!=='salmon').length;
  }));
}
function hawks(cells:Cell[],letter:Letter,idx:Map<string,Cell>):number{
  const isolated=cells.map(c=>neighbors(c).every(p=>idx.get(key(p))?.animal!=='hawk'));
  if(letter==='A') return at([0,2,5,8,11,14,18,22,26],isolated.filter(Boolean).length);
  const masks=new Map<number,number>(), sees=new Set<number>();let lines=0;
  for(let i=0;i<cells.length;i++) for(let j=i+1;j<cells.length;j++){
    const a=cells[i], b=cells[j], dq=b.q-a.q, dr=b.r-a.r, dist=distance(a,b);
    if(dist<=1 || (dq!==0 && dr!==0 && dq+dr!==0)) continue;
    const types=new Set<Animal>();let blocked=false;
    for(let t=1;t<dist;t++){const animal=idx.get(key({q:a.q+t*(dq/dist),r:a.r+t*(dr/dist)}))?.animal;
      if(animal==='hawk'){blocked=true;break;} if(animal) types.add(animal);}
    if(blocked) continue;lines++;sees.add(i);sees.add(j);
    masks.set((1<<i)|(1<<j),at([0,4,7,9],types.size));
  }
  if(letter==='B') return at([0,0,5,9,12,16,20,24,28],[...sees].filter(i=>isolated[i]).length);
  if(letter==='C') return lines*3;
  return bestDisjoint(cells.length,masks);
}
function foxes(cells:Cell[],letter:Letter,idx:Map<string,Cell>):number{
  function counts(g:Cell[]){const c=record(ANIMALS,()=>0);for(const n of boundary(idx,g)) c[n.animal!]++;return c;}
  const pairs=(c:Record<Animal,number>)=>ANIMALS.filter(a=>a!=='fox'&&c[a]>=2).length;
  if(letter==='D'){
    const choices=new Map<number,number>();
    for(let i=0;i<cells.length;i++) for(let j=i+1;j<cells.length;j++) if(distance(cells[i],cells[j])===1)
      choices.set((1<<i)|(1<<j),[0,5,7,9,11][pairs(counts([cells[i],cells[j]]))]);
    return bestDisjoint(cells.length,choices);
  }
  return sum(cells.map(c=>{const m=counts([c]);
    if(letter==='A') return ANIMALS.filter(a=>m[a]>0).length;
    if(letter==='B') return [0,3,5,7][pairs(m)];
    return Math.max(0,...ANIMALS.filter(a=>a!=='fox').map(a=>m[a]));
  }));
}
export function wildlifeScore(board:Cell[],animal:Animal,letter:Letter,mode:CaConfig['mode']='standard'):number{
  const cells=singles(board,animal);
  if(mode==='family') return sum(groups(cells).map(g=>at([0,2,5,9],g.length)));
  if(animal==='bear') return bears(cells,letter);
  if(animal==='elk') return elk(cells,letter);
  const idx=new Map(board.map(c=>[key(c),c]));
  if(animal==='salmon') return salmon(cells,letter,idx);
  if(animal==='hawk') return hawks(cells,letter,idx);
  return foxes(cells,letter,idx);
}
export function majorityBonuses(counts:number[]):number[]{
  const awards=counts.map(()=>0), top=Math.max(...counts);
  if(top<=0) return awards;
  if(counts.length===1) return [top>=7?2:0];
  const topSeats=counts.map((c,i)=>c===top?i:-1).filter(i=>i>=0);
  for(const i of topSeats) awards[i]=counts.length===2?(topSeats.length===1?2:1):(topSeats.length===1?3:topSeats.length===2?2:1);
  if(counts.length>=3&&topSeats.length===1){
    const rest=counts.filter(n=>n<top), second=Math.max(...rest);
    if(second>0&&rest.filter(n=>n===second).length===1) awards[counts.indexOf(second)]=1;
  }
  return awards;
}
export function scoreGame(players:CaPlayer[],cards:Record<Animal,Letter>,mode:CaConfig['mode'],familyMajority=true):Score[]{
  const scores:Score[]=players.map(p=>({seatId:p.seatId,nature:p.nature,wildlife:record(ANIMALS,a=>wildlifeScore(p.board,a,cards[a],mode)),
    corridors:habitatScore(p.board),majorities:record(HABITATS,()=>0),total:0}));
  for(const h of HABITATS){
    const bonus=mode==='family'&&!familyMajority?scores.map(()=>0):majorityBonuses(scores.map(s=>s.corridors[h]));
    scores.forEach((s,i)=>{s.majorities[h]=bonus[i];});
  }
  for(const s of scores) s.total=sum(Object.values(s.wildlife))+sum(Object.values(s.corridors))+sum(Object.values(s.majorities))+s.nature;
  return scores;
}
export function winningSeats(scores:Score[]):string[]{
  const best=Math.max(...scores.map(s=>s.total)), tied=scores.filter(s=>s.total===best), mostNature=Math.max(...tied.map(s=>s.nature));
  return tied.filter(s=>s.nature===mostNature).map(s=>s.seatId);
}
