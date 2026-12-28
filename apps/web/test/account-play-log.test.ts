import { beforeEach,expect,it,vi } from "vitest";
const state=vi.hoisted(()=>({signedIn:false,pending:false}));
vi.mock("../src/account.ts",()=>({getAccount:()=>state.signedIn?{accountId:"synthetic"}:null,accountPending:()=>state.pending}));
import { readPlays,recordPlay } from "../src/play-log.ts";
beforeEach(()=>{state.signedIn=false;state.pending=false;const data=new Map<string,string>();vi.stubGlobal("localStorage",{getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>void data.set(k,v)});});
it("account and unresolved-prior-account history never pollute the old guest tally; guest resumes after logout",()=>{
 expect(recordPlay("un","A")).toBe(true);const old=localStorage.getItem("hall:plays"),recent=localStorage.getItem("hall:recent");
 state.signedIn=true;expect(recordPlay("rr","B")).toBe(false);
 state.signedIn=false;state.pending=true;expect(recordPlay("tt","C")).toBe(false);
 expect(localStorage.getItem("hall:plays")).toBe(old);expect(localStorage.getItem("hall:recent")).toBe(recent);
 state.pending=false;expect(recordPlay("rr","D")).toBe(true);expect(readPlays()).toMatchObject({total:2,games:{un:1,rr:1}});expect(JSON.parse(localStorage.getItem("hall:recent")!)).toEqual(["rr","un"]);
});
