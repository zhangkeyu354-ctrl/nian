import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
const source=readFileSync("apps/web/public/route-probe-v1.js","utf8");
type Row={url:string;name:string;passed:number;total:number;ms:number|null};
type Api={lines:{url:string;name:string}[];supported():boolean;choose(rows:Row[],current:string):{url:string|null;kind:string};summarize(line:{url:string;name:string},samples:(number|null)[]):Row;measure(signal:AbortSignal):Promise<Row[]|null>;resultText(row:Row):string};
function fixture(fetch:typeof globalThis.fetch=globalThis.fetch, overrides:Record<string,unknown>={}) {
  const root={fetch,AbortController,Request,Promise,crypto:globalThis.crypto,performance,setTimeout,clearTimeout,Date,Uint8Array,...overrides} as typeof globalThis & {ZailaiRouteProbe:Api};
  runInNewContext(source,{window:root,Promise,Date,Uint8Array,setTimeout,clearTimeout,Infinity,isFinite});
  return root.ZailaiRouteProbe;
}
describe("route recommendation from multiple evidence points",()=>{
  const api=fixture(),[main,a,b]=api.lines;
  const rows=(m:(number|null)[],x:(number|null)[],y:(number|null)[])=>[api.summarize(main,m),api.summarize(a,x),api.summarize(b,y)];
  it("uses median, not best lucky sample, and counts failures",()=>{
    expect(rows([12,450,470],[130,null,140],[null,null,null])).toEqual([
      {...main,passed:3,total:3,ms:450},{...a,passed:2,total:3,ms:135},{...b,passed:0,total:3,ms:null}
    ]);
  });
  it("prefers 3/3 reachable to quick but intermittent",()=>expect(api.choose(rows([300,330,340],[20,25,null],[null,null,null]),a.url)).toEqual({url:main.url,kind:"recommend"}));
  it("keeps a reliable current line for near-ties",()=>expect(api.choose(rows([170,185,190],[165,180,188],[500,600,550]),main.url)).toEqual({url:main.url,kind:"stay"}));
  it("does recommend backup if materially faster",()=>expect(api.choose(rows([420,410,430],[120,130,115],[300,350,400]),main.url)).toEqual({url:a.url,kind:"recommend"}));
  it("does recommend primary if materially faster",()=>expect(api.choose(rows([80,90,95],[210,215,220],[330,345,350]),a.url)).toEqual({url:main.url,kind:"recommend"}));
  it("shows no arbitrary winner if two usable routes are close",()=>expect(api.choose(rows([null,null,null],[98,110,102],[97,111,104]),main.url)).toEqual({url:null,kind:"similar"}));
  it("does not call a single lucky probe stable",()=>expect(api.choose(rows([10,null,null],[null,null,null],[100,null,null]),main.url)).toEqual({url:null,kind:"none"}));
  it("only calls partial evidence available",()=>expect(api.choose(rows([null,null,null],[98,110,null],[null,null,null]),main.url)).toEqual({url:a.url,kind:"available"}));
  it("does not need layout or modern module APIs for static candidate; same source embedded",()=>{
    expect(readFileSync("docs/backup-route/render-route-recommendation-candidate.html","utf8")).toContain(source);
    expect(fixture(undefined,{Request:undefined}).supported()).toBe(false);
    expect(fixture(undefined,{AbortController:undefined}).supported()).toBe(false);
  });
  it("uses nine unique uncredentialed, non-referring no-store GETs; validates challenge",async()=>{
    const calls:string[]=[];
    const test=fixture(async (resource,init)=>{
      expect(init).toMatchObject({method:"GET",mode:"cors",credentials:"omit",cache:"no-store",redirect:"error",referrer:"",referrerPolicy:"no-referrer"});
      expect(init?.headers).toBeUndefined();
      const u=new URL(String(resource));const n=u.searchParams.get("n");expect(n).toMatch(/^[0-9a-f]{32}$/);calls.push(n!);
      expect(u.pathname).toBe("/route-probe/v1");expect([...u.searchParams.keys()]).toEqual(["n"]);
      return new Response(u.origin===new URL(main.url).origin?"zl-route-v1:"+n:"stale or captive portal",{status:200,headers:{"content-type":"text/plain; charset=utf-8"}});
    });
    const results=await test.measure(new AbortController().signal);
    expect(results?.map(x=>x.passed)).toEqual([3,0,0]);expect(new Set(calls).size).toBe(9);
  });
  it("rejects an opaque, redirected, HTML or wrong-length response",async()=>{
    let i=0;
    const test=fixture(async (_resource,_init)=> {
      const options=[{type:"opaque"},{redirected:true},{headers:new Headers({"content-type":"text/html"})},{headers:new Headers({"content-type":"text/plain","content-length":"5000"})}];
      return {status:200,type:"cors",redirected:false,headers:new Headers({"content-type":"text/plain"}),text:()=>Promise.resolve("dummy"),...options[i++%4]} as Response;
    });
    expect((await test.measure(new AbortController().signal))?.map(x=>x.passed)).toEqual([0,0,0]);
  });
  it("bounds slow connections, aborts all outstanding work without next rounds",async()=>{
    const calls:AbortSignal[]=[];
    const test=fixture(async (_resource,init)=>{calls.push(init!.signal!);return new Promise(()=>{});});
    const ctl=new AbortController();
    const p=test.measure(ctl.signal);await Promise.resolve();await Promise.resolve();ctl.abort();
    expect(await p).toBeNull();expect(calls.length).toBe(3);expect(calls.every(s=>s.aborted)).toBe(true);
  });
});