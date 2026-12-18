import { key } from "../../../../packages/shared/src/ca/hex.ts";
import { corridorGroups } from "../../../../packages/shared/src/ca/landmark-scoring.ts";
import { wildlifeScore } from "../../../../packages/shared/src/ca/scoring.ts";
import type { CaLastPlacement } from "../../../../packages/shared/src/ca-protocol.ts";
import type { Animal, CaView, Cell, Habitat, Point } from "../../../../packages/shared/src/ca/types.ts";

export type PlacementEcho = {
 turn:number;
 corridors:{land:Habitat; merged:number; cells:Set<string>}[];
 animal?:{kind:Animal; point:Point; delta:number};
};

/** Visual observation, not an extra rule or a score award. Only accepted, contiguous board snapshots. */
export function placementEcho(before:Cell[],after:Cell[],take:Pick<CaLastPlacement,"tileId"|"turn"|"position"|"rotation"|"wildlifeAt">&{animal?:Animal},rules:Pick<CaView,"cards"|"mode">):PlacementEcho|null{
 const at=key(take.position), latest=new Map(after.map(c=>[key(c),c])), placed=latest.get(at);
 if(after.length!==before.length+1||placed?.tile.id!==take.tileId||placed.rotation!==take.rotation||before.some(c=>key(c)===at))return null;
 const wildlifeAt=take.wildlifeAt&&key(take.wildlifeAt);
 const species=take.animal;
 if(wildlifeAt&&!species)return null;
 // Refuse a mixed snapshot (e.g. seat reconnect skipped a placement or two quick-supply moves).
 for(const c of before){
  const own=key(c),now=latest.get(own);
  if(!now||now.tile.id!==c.tile.id||now.rotation!==c.rotation||now.landmark?.id!==c.landmark?.id||
    (own===wildlifeAt?c.animal!==null||now.animal!==take.animal:now.animal!==c.animal))return null;
 }
 if(placed.animal!==(at===wildlifeAt?take.animal:null)||wildlifeAt&&!latest.has(wildlifeAt))return null;
 const corridors:PlacementEcho["corridors"]=[];
 for(const land of new Set(placed.tile.edges)){
  const joined=corridorGroups(after,land).find(group=>group.some(c=>key(c)===at));
  if(!joined)continue;
  const cells=new Set(joined.map(key));
  const original=corridorGroups(before,land).filter(group=>group.some(c=>cells.has(key(c))));
  // This added tile connects one new terrain face to each distinct old
  // region at most once, even if that old region shares several sides.
  if(original.length)corridors.push({land,merged:original.length,cells});
 }
 const delta=take.wildlifeAt&&species
  ?wildlifeScore(after,species,rules.cards[species],rules.mode)
   -wildlifeScore(before,species,rules.cards[species],rules.mode) : 0;
 const animal=delta&&take.wildlifeAt&&species?{kind:species,point:take.wildlifeAt,delta}:undefined;
 return corridors.length||animal?{turn:take.turn,corridors,...(animal?{animal}:{})}:null;
}
