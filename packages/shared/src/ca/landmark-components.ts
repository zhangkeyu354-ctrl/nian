/** Verified retail Landmarks geometry (45 draws and five fixed starting boards).
 * Facts only. See docs/cascadia/自然地标扩展板块来源.md.
 * Edges are [east, southeast, southwest, west, northwest, northeast]. */
import type { Animal, Catalog, Habitat, Starter, Tile } from './types.ts';
const habitats: Record<string, Habitat>={M:'mountain',F:'forest',P:'prairie',W:'wetland',R:'river'};
const wildlife: Record<string, Animal>={B:'bear',E:'elk',S:'salmon',H:'hawk',X:'fox'};
const tilesRaw: ReadonlyArray<readonly [string,string,string,boolean]>=[
  ['LM-T001','PRRWWP','S',true],
  ['LM-T005','PPWWWW','SX',false],
  ['LM-T007','RFFMMR','B',true],
  ['LM-T011','RRPPPP','BS',false],
  ['LM-T013','PFFMMP','E',true],
  ['LM-T014','MFFRRM','B',true],
  ['LM-T017','MMMMMM','B',true],
  ['LM-T025','PRRMMP','BHX',false],
  ['LM-T034','MFFPPM','E',true],
  ['LM-T035','WWPPPP','EH',false],
  ['LM-T039','RRFFFF','ES',false],
  ['LM-T040','FWWPPF','X',true],
  ['LM-T041','WWRRRR','SX',false],
  ['LM-T042','PPPPPP','ESX',false],
  ['LM-T044','PPPPPP','X',true],
  ['LM-T045','RRRRRR','S',true],
  ['LM-T047','RRRRRR','BSH',false],
  ['LM-T048','FFMMMM','BE',false],
  ['LM-T050','FFFFFF','BEX',false],
  ['LM-T055','WWMMMM','BX',false],
  ['LM-T058','MMFFFF','HX',false],
  ['LM-T061','PRRFFP','ESH',false],
  ['LM-T062','WWWWWW','SHX',false],
  ['LM-T066','WRRPPW','S',true],
  ['LM-T067','WFFMMW','BES',false],
  ['LM-T068','FFRRRR','EH',false],
  ['LM-T069','MMMMMM','BEH',false],
  ['LM-T070','WPPMMW','BSX',false],
  ['LM-T074','WRRFFW','EHX',false],
  ['LM-T084','PPMMMM','BS',false],
  ['LM-T085','PPFFFF','HX',false],
  ['LM-T088','WWFFFF','BH',false],
  ['LM-T090','FFWWWW','EX',false],
  ['LM-T096','FFFFFF','E',true],
  ['LM-T101','RRWWWW','BX',false],
  ['LM-T106','MRRWWM','H',true],
  ['LM-T107','MMWWWW','ES',false],
  ['LM-T110','MMRRRR','BH',false],
  ['LM-T111','WWWWWW','H',true],
  ['LM-T117','FFPPPP','BE',false],
  ['LM-T119','PPRRRR','SH',false],
  ['LM-T122','PWWFFP','X',true],
  ['LM-T125','MMPPPP','SH',false],
  ['LM-T126','RRMMMM','EX',false],
  ['LM-T128','WRRMMW','H',true],
];
const starterRaw: ReadonlyArray<readonly [string,string,string,string,string,string,string]>=[
  ['LM-S000','W','S','PPPMMM','BSX','RFFFRR','EH'],
  ['LM-S004','F','X','WWWPPP','SHX','MRRRMM','BE'],
  ['LM-S006','P','E','FFFMMM','BEH','RWWWRR','SX'],
  ['LM-S007','M','H','RRRPPP','BHX','WFFFWW','ES'],
  ['LM-S008','R','B','WWWMMM','BHX','PFFFPP','ES'],
];
function tile(id:string,sides:string,animals:string,keystone:boolean):Tile {
  return {id,edges:Array.from(sides,h=>habitats[h]) as Tile['edges'],allows:Array.from(animals,a=>wildlife[a]),keystone};
}
const tiles=tilesRaw.map(([id,e,a,k])=>tile(id,e,a,k));
const starters:Starter[]=starterRaw.map(([id,top,ta,left,la,right,ra])=>({
  id,cells:[
    {q:0,r:0,rotation:0,tile:tile(id+'-top',top.repeat(6),ta,true)},
    {q:-1,r:1,rotation:0,tile:tile(id+'-left',left,la,false)},
    {q:0,r:1,rotation:0,tile:tile(id+'-right',right,ra,false)}
  ]
}));
export const LANDMARK_COMPONENTS:Catalog={tiles,starters};
