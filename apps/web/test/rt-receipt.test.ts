import {beforeEach,expect,it,vi} from "vitest";
import type {RichReceipt} from "../../../packages/rich-town/src/receipt.ts";
const fakeStore=()=>{const m=new Map<string,string>();return{getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>m.set(k,v)}};
const account=vi.hoisted(()=>({id:null as string|null,pending:false}));vi.mock("../src/account.ts",()=>({getAccount:()=>account.id?{accountId:account.id}:null,pendingAccountId:()=>account.id,accountPending:()=>account.pending}));
import {receiveReceipt,activeReceipt,closeReceipt,saveReceipt,savedReceipts,removeReceipt,reviewLatest} from "../src/rt/receipt-store.ts";
const r=(id:string)=>({id,rows:[{seat:0},{seat:1}]} as RichReceipt);
beforeEach(()=>{vi.stubGlobal("window",new EventTarget());vi.stubGlobal("sessionStorage",fakeStore());vi.stubGlobal("localStorage",fakeStore());vi.stubGlobal("location",{search:"?game=rt&room=ABCD"});account.id=crypto.randomUUID();account.pending=false;});
it("final sync, refresh, room returned and repeated packets cannot erase or reopen a dismissed receipt",async()=>{
 receiveReceipt(r("one"),0,"ABCD");const original=activeReceipt()!;expect(original.report.id).toBe("one");
 receiveReceipt(r("one"),0,"ABCD");expect(activeReceipt()).toBe(original);
 vi.resetModules();const fresh=await import("../src/rt/receipt-store.ts");expect(fresh.activeReceipt()).toEqual(original);
 closeReceipt("one");receiveReceipt(r("one"),0,"ABCD");expect(activeReceipt()).toBeNull();
 reviewLatest("ABCD");expect(activeReceipt()?.report.id).toBe("one");
});
it("the other player may advance: active result remains until its owner closes it",()=>{
 receiveReceipt(r("game1"),0,"ABCD");receiveReceipt(r("game2"),0,"ABCD");expect(activeReceipt()?.report.id).toBe("game1");
 closeReceipt("game1");expect(activeReceipt()?.report.id).toBe("game2");closeReceipt("game2");expect(activeReceipt()).toBeNull();
});
it("explicit archive is separate for guests and accounts, and not shown while identity is pending",()=>{
 receiveReceipt(r("private"),0,"ABCD");const e=activeReceipt()!;expect(savedReceipts()).toEqual([]);expect(saveReceipt(e)).toBe(true);saveReceipt(e);expect(savedReceipts()).toHaveLength(1);
 const old=account.id;account.id=null;expect(activeReceipt()).toBeNull();expect(savedReceipts()).toEqual([]);account.id=old;account.pending=true;expect(activeReceipt()).toBeNull();expect(savedReceipts()).toEqual([]);account.pending=false;expect(removeReceipt("private")).toBe(true);expect(savedReceipts()).toEqual([]);
});
it("does not follow users into unrelated rooms, but remains in the same party after all game params vanish",()=>{
 location.search="?party=PART&game=rt&room=ABCD";receiveReceipt(r("party"),1,"ABCD");location.search="?party=PART";expect(activeReceipt()?.mine).toBe(1);location.search="?party=Other";expect(activeReceipt()).toBeNull();
});
