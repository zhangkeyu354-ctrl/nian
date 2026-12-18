/** Standard retail base tiles only. See docs/cascadia/基础版组件来源.md.
 * Habitat edges in engine directions: E, SE, SW, W, NW, NE. Three starter
 * cells are fixed; own identifiers are not publisher component numbers. */
import type { Animal, Catalog, Habitat, Tile, Starter } from './types.ts';

const habitats: Record<string,Habitat>={M:'mountain',F:'forest',P:'prairie',W:'wetland',R:'river'};
const species: Record<string,Animal>={B:'bear',E:'elk',S:'salmon',H:'hawk',X:'fox'};
/** One entry in the list = one physical draw tile, including duplicates. */
const roster: readonly (readonly [string,string])[]=[
  ['M','B E E H H'],
  ['F','B B E X X'],
  ['P','E E S S X'],
  ['W','S S H X X'],
  ['R','B B S H H'],
  ['MF','BH BX EH EX BEH BEX'],
  ['MP','BS ES EH HX BEX BSX'],
  ['MW','BS EH EX SH BES BHX'],
  ['MR','BE BS BH EH SH BSH'],
  ['FP','BE BX ES EX SX ESX'],
  ['FW','BS BX ES EH HX ESH'],
  ['FR','BE BS BX EH SX EHX'],
  ['PW','ES EX SH HX ESX SHX'],
  ['PR','BX ES EH HX BSX BHX'],
  ['WR','BS BH SH SX HX BSH'],
];
/** Anchor terrain, anchor animal, lower-left sides and animals, lower-right sides and animals. */
const starting:readonly (readonly [string,string,string,string,string,string])[]=[
  ['M','B','WWWFFF','EHX','RPPPRR','BS'],
  ['F','E','RRRMMM','BEH','WPPPWW','SX'],
  ['P','X','RRRWWW','SHX','FMMMFF','BE'],
  ['W','H','FFFRRR','ESH','PMMMPP','BX'],
  ['R','S','FFFPPP','BES','MWWWMM','HX'],
];
function makeTile(id:string,edgeKey:string,animalKey:string):Tile {
  const edges = Array.from(edgeKey,k=>habitats[k]) as Tile['edges'];
  return {id,edges,allows:Array.from(animalKey,k=>species[k]),keystone:new Set(edges).size===1};
}
const tiles=roster.flatMap(([pair,animals])=>{
  const [left,right]=pair;
  const edges=right ? right+right+left+left+left+right : left.repeat(6);
  return animals.split(' ').map((a,i)=>makeTile('ca-'+pair.toLowerCase()+'-'+(i+1),edges,a));
});
const starters:Starter[]=starting.map(([h,a,le,la,re,ra])=>{
  const id='ca-starter-'+h.toLowerCase();
  return {id,cells:[
    {q:0,r:0,rotation:0,tile:makeTile(id+'-top',h.repeat(6),a)},
    {q:-1,r:1,rotation:0,tile:makeTile(id+'-left',le,la)},
    {q:0,r:1,rotation:0,tile:makeTile(id+'-right',re,ra)},
  ]};
});
export const BASE_CATALOG:Catalog={tiles,starters};
