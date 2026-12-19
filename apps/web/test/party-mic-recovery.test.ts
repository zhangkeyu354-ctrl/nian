import { afterEach, expect, it, vi } from "vitest";
import { canOfferPartyCapture, clearPartyCapture, rememberPartyCapture } from "../src/voice/party-mic-recovery.ts";
afterEach(()=>vi.unstubAllGlobals());
it("offers a button only for the same member, room and voice generation in this session",()=>{
  const session=new Map<string,string>(), localWrite=vi.fn();
  vi.stubGlobal("sessionStorage",{setItem:(key:string,value:string)=>session.set(key,value),getItem:(key:string)=>session.get(key),removeItem:(key:string)=>session.delete(key)});
  vi.stubGlobal("localStorage",{setItem:localWrite});
  const seat={code:"A123",memberId:"m1",modeVersion:2};
  expect(canOfferPartyCapture(seat)).toBe(false);rememberPartyCapture(seat);
  expect(canOfferPartyCapture(seat)).toBe(true);
  expect(canOfferPartyCapture({...seat,modeVersion:4})).toBe(false);
  expect(canOfferPartyCapture({...seat,memberId:"m2"})).toBe(false);
  expect(canOfferPartyCapture({...seat,code:"B234"})).toBe(false);
  expect(localWrite).not.toHaveBeenCalled();clearPartyCapture();expect(canOfferPartyCapture(seat)).toBe(false);
});
