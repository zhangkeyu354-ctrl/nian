import { afterEach,describe,expect,it,vi } from "vitest";
function browser(hint?:string){
 const values=new Map<string,string>();if(hint)values.set("zl:account-presence",hint);
 vi.stubGlobal("localStorage",{getItem:(k:string)=>values.get(k)??null,setItem:(k:string,v:string)=>values.set(k,v),removeItem:(k:string)=>values.delete(k)});
 vi.stubGlobal("document",{cookie:""});vi.stubGlobal("location",{protocol:"http:"});
 return values;
}
afterEach(()=>{vi.unstubAllGlobals();vi.resetModules();});
describe("optional account / Take Time guest book",()=>{
 it("does not depend on account fetch to preserve existing guest progress",async()=>{
 const v=browser();const {saveBook,loadGuestBook}=await import("../src/tt/book.ts");
 saveBook({tried:{"1-1":2},done:{"1-1":{n:2,tokens:[]}}});
 expect(v.get("tt-book")).toBeTruthy();expect(loadGuestBook().tried["1-1"]).toBe(2);
 });
 it("does not leak unresolved prior-account progress into shared guest storage",async()=>{
 const v=browser("prior-opaque-id");const {saveBook,loadBook}=await import("../src/tt/book.ts");
 saveBook({tried:{"1-1":2},done:{"1-1":{n:2,tokens:[]}}});
 expect(v.get("tt-book")).toBeUndefined();expect(loadBook().tried).toEqual({});
 });
});
