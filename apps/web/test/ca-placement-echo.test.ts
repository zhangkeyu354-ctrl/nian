import { describe, expect, it } from "vitest";
import type { CaLastPlacement } from "../../../packages/shared/src/ca-protocol.ts";
import type { CaMode, CaView, Cell, Habitat } from "../../../packages/shared/src/ca/types.ts";
import { placementEcho } from "../src/ca/ca-placement-echo.ts";

const left:CaView["cards"]={bear:"A",elk:"A",salmon:"A",hawk:"A",fox:"A"};
const mode=(mode:CaMode="standard")=>({mode,cards:left});
function cell(q:number,r:number,animal:Cell["animal"]=null,land:Habitat="forest"):Cell{
 return {q,r,animal,rotation:0,tile:{id:`tile-${q}-${r}`,allows:["bear","elk","hawk","salmon","fox"],keystone:false,edges:[land,land,land,land,land,land]}};
}
function receipt(p:Cell,wildlifeAt:CaLastPlacement["wildlifeAt"]=null,animal:CaLastPlacement["animal"]="bear"):CaLastPlacement{
 return {match:1,turn:7,seatId:"a",tileId:p.tile.id,position:{q:p.q,r:p.r},rotation:p.rotation,tileIndex:0,tokenIndex:0,wildlifeAt,animal,earnedNature:false};
}
describe("confirmed Cascadia placement feedback",()=>{
 it("counts distinct matching regions first attached to the new tile, and marks their exact union",()=>{
  const before=[cell(1,0),cell(-1,1),cell(0,-1),cell(7,7)];
  const p=cell(0,0);
  expect(placementEcho(before,[...before,p],receipt(p),mode())).toEqual({
   turn:7,corridors:[{land:"forest",merged:3,cells:new Set(["1,0","-1,1","0,-1","0,0"])}],
  });
 });
 it("counts a true extension once and never double-counts already joined sides",()=>{
  const p=cell(0,0),a=cell(1,0),b=cell(0,1);
  expect(placementEcho([a],[a,p],receipt(p),mode())?.corridors[0]?.merged).toBe(1);
  expect(placementEcho([a,b],[a,b,p],receipt(p),mode())?.corridors[0]?.merged).toBe(1);
  const wrong=cell(1,0,null,"river");
  expect(placementEcho([wrong],[wrong,p],receipt(p),mode())).toBeNull();
 });
 it("keeps independent mixed-habitat joins separate and honors rotated edges",()=>{
  const p=cell(0,0);p.tile.edges=["forest","forest","forest","river","river","river"];p.rotation=1;
  const before=[cell(0,1),cell(-1,0),cell(0,-1,null,"river"),cell(1,0,null,"river")];
  expect(placementEcho(before,[...before,p],receipt(p),mode())?.corridors.map(c=>[c.land,c.merged,[...c.cells].sort()])).toEqual([
   ["forest",2,["-1,0","0,0","0,1"]],["river",2,["0,-1","0,0","1,0"]],
  ]);
 });
 it("shows the signed real difference for the placed species, including a net loss",()=>{
  const h=cell(1,0,"hawk"),p=cell(0,0,"hawk");
  const effect=placementEcho([h],[h,p],receipt(p,p,"hawk"),mode());
  expect(effect?.animal).toMatchObject({kind:"hawk",delta:-2});
 });
 it("uses the actual family and intermediate score tables, including pre-existing placement sites",()=>{
  const p=cell(0,0),resident=cell(1,0,"bear"),empty=cell(2,0);
  const after=[resident,{...empty,animal:"bear" as const},p];
  expect(placementEcho([resident,empty],after,receipt(p,empty),mode("family"))?.animal?.delta).toBe(3);
  expect(placementEcho([resident,empty],after,receipt(p,empty),mode("intermediate"))?.animal?.delta).toBe(5);
 });
 it("suppresses release, zero and another species' points, and ignores mixed snapshots",()=>{
  const fox=cell(1,0,"fox"),empty=cell(0,0,null,"river"),salmon={...empty,animal:"salmon" as const};
  // Salmon C scores zero for a single token, although the neighboring Fox A gains a point.
  expect(placementEcho([fox],[fox,salmon],receipt(salmon,salmon,"salmon"),{mode:"standard",cards:{...left,salmon:"C"}})).toBeNull();
  expect(placementEcho([fox],[fox,empty],receipt(empty),mode())).toBeNull();
  expect(placementEcho([fox],[{...fox,animal:"elk"},empty],receipt(empty),mode())).toBeNull();
 });
});
