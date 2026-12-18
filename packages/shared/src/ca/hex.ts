import type {Cell, Point, Habitat} from './types.ts';
export const DIRECTIONS:readonly Point[]=[{q:1,r:0},{q:0,r:1},{q:-1,r:1},{q:-1,r:0},{q:0,r:-1},{q:1,r:-1}];
export const key=(p:Point)=>p.q+','+p.r;
export const neighbor=(p:Point,d:number):Point=>({q:p.q+DIRECTIONS[d].q,r:p.r+DIRECTIONS[d].r});
export const neighbors=(p:Point):Point[]=>DIRECTIONS.map((_,d)=>neighbor(p,d));
export const distance=(p:Point,b:Point):number=>Math.max(Math.abs(b.q-p.q),Math.abs(b.r-p.r),Math.abs((b.q+b.r)-(p.q+p.r)));
export function edge(c:Cell,d:number):Habitat{return c.tile.edges[(d-c.rotation+6)%6];}
export function frontier(board:Cell[]):Point[]{
  const occupied = new Set(board.map(key)); const out=new Map<string,Point>();
  for(const cell of board) for(const p of neighbors(cell)) if(!occupied.has(key(p))) out.set(key(p),p);
  return [...out.values()];
}
export function groups(cells:Cell[],connect:(from:Cell,d:number,to:Cell)=>boolean=()=>true):Cell[][]{
  const index=new Map(cells.map(c=>[key(c),c])); const seen=new Set<string>(); const out:Cell[][]=[];
  for(const c of cells){if(seen.has(key(c))) continue; const cluster=[c];seen.add(key(c));
    for(let i=0;i<cluster.length;i++){const cur=cluster[i];for(let d=0;d<6;d++){const n=index.get(key(neighbor(cur,d)));
      if(n&&!seen.has(key(n))&&connect(cur,d,n)){seen.add(key(n));cluster.push(n);}
    }}
    out.push(cluster);
  }
  return out;
}
