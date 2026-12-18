import { expect, it } from "vitest";
import type { CaView, Cell } from "../../../packages/shared/src/ca/types.ts";
import { auxPlacementStage, captureAuxPlacement, confirmAuxPlacement } from "../src/ca/ca-aux-placement-echo.ts";
type Room=Parameters<typeof captureAuxPlacement>[0];

const old:Cell={q:1,r:0,rotation:0,animal:"hawk",tile:{id:"old",keystone:false,allows:["hawk"],edges:["forest","forest","forest","forest","forest","forest"]}};
const tile={...old.tile,id:"draft"};
const added:Cell={q:0,r:0,rotation:0,tile,animal:"hawk"};
const ticket={afterMarket:1,revision:2};
const act={type:"quick-place" as const,ticket,pairId:"draft",q:0,r:0,rotation:0,wildlifeAt:{q:0,r:0}};
const pair={tile,animal:"hawk" as const};
const quick:NonNullable<CaView["quick"]>={marketLimit:15,bonusLimit:5,seats:[{seatId:"me",pairs:[pair],window:{blocked:null,ticket}}]};
function room():Room {
 return {code:"ABCD",match:4,version:7,me:0,phase:"playing",
  seats:[{id:"me",online:true,name:"我"},{id:"other",online:true,name:"别人"}],
  info:{turn:4,phase:"playing",activeSeatId:"other",market:[],mode:"standard",familyMajority:true,
   canClearTriple:false,cards:{bear:"A",elk:"A",salmon:"A",hawk:"A",fox:"A"},winners:[],results:null,
   players:[{seatId:"me",nature:0,turns:1,board:[old]}],quick},
 };
}
function acknowledged(input:Room,cell:Cell=added){const info=input.info!;return {...input,version:10,info:{...info,players:[{...info.players[0],board:[old,cell]}]}}}
it("private supply uses the exactly accepted pair's board delta even if an unrelated room version advanced",()=>{
 const before=room(),intent=captureAuxPlacement(before,"me",act)!;
 const next=acknowledged(before);next.info.quick={...quick,seats:[{seatId:"me",pairs:[],window:{ticket:null,blocked:"used"}}]};
 expect(next.info.turn).toBe(before.info!.turn);
 expect(confirmAuxPlacement(intent,{ok:true,snapshot:next})).toEqual({
  turn:10,corridors:[{land:"forest",merged:1,cells:new Set(["0,0","1,0"])}],animal:{kind:"hawk",point:{q:0,r:0},delta:-2},
 });
});
it("recognizes the final selected keystone across setup's change of active seat without any animal",()=>{
 const before=room(), played={...added,animal:null};
 const landmarks={firstSeatId:"other",offers:[],setupTiles:[tile],tokens:{forest:2,river:2,wetland:2,prairie:2,mountain:2}};
 before.info={...before.info!,quick:undefined,landmarks,activeSeatId:"me"};
 const a={type:"setup-keystone" as const,tileIndex:0,q:0,r:0,rotation:0};
 const intent=captureAuxPlacement(before,"me",a)!;
 const next=acknowledged(before,played);next.info={...next.info,landmarks:{...landmarks,setupTiles:null},activeSeatId:"other"};
 expect(confirmAuxPlacement(intent,{ok:true,snapshot:next})).toEqual({
  turn:10,corridors:[{land:"forest",merged:1,cells:new Set(["0,0","1,0"])}],
 });
 expect(confirmAuxPlacement(intent,{ok:true,snapshot:acknowledged(before,played)})).toBeNull();
});
it("rejects other view/seat, stale tickets, wrong pairing, failed and unproven acknowledgements",()=>{
 const before=room(),intent=captureAuxPlacement(before,"me",act)!;
 expect(captureAuxPlacement(before,"other",act)).toBeNull();
 expect(captureAuxPlacement({...before,me:-1},"me",act)).toBeNull();
 expect(captureAuxPlacement(before,"me",{...act,ticket:{...ticket,revision:3}})).toBeNull();
 const next=acknowledged(before);next.info.quick={...quick,seats:[{seatId:"me",pairs:[],window:{ticket:null,blocked:"used"}}]};
 for(const ack of [{ok:false,snapshot:next},{ok:true},{ok:true,snapshot:{...next,me:1}},{ok:true,snapshot:{...next,code:"AAAA"}},{ok:true,snapshot:{...next,match:99}},{ok:true,snapshot:{...next,version:before.version}},{ok:true,snapshot:acknowledged(before)}])
  expect(confirmAuxPlacement(intent,ack)).toBeNull();
});

it("retires prior setup echoes after the preparation map changes and keeps the last ACK in the main stage",()=>{
 const reserves=(...ids:string[])=>ids.map(id=>({...tile,id}));
 const phase=(id:string,tiles:ReturnType<typeof reserves>|null)=>({
  activeSeatId:id,landmarks:{firstSeatId:"first",setupTiles:tiles,offers:[],tokens:{mountain:0,forest:0,prairie:0,wetland:0,river:0}}
 });
 const afterFirst=phase("second",reserves("b","c")),afterFirstNewProjection=phase("second",reserves("b","c"));
 const afterSecond=phase("first",reserves("c")),afterLast=phase("first",null);
 expect(auxPlacementStage(afterFirst)).toBe(auxPlacementStage(afterFirstNewProjection));
 expect(auxPlacementStage(afterFirst)).not.toBe(auxPlacementStage(afterSecond));
 expect(auxPlacementStage(afterSecond)).not.toBe(auxPlacementStage(afterLast));
 expect(auxPlacementStage(afterLast)).toEqual(auxPlacementStage({activeSeatId:"second"}));
});
