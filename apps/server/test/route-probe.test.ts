import { describe, expect, it } from "vitest";
import type { IncomingMessage, ServerResponse } from "node:http";
import { entryPolicy } from "../src/entry-policy.ts";
import { createRouteProbe, PRIMARY_ROUTE_ORIGIN, ROUTE_PROBE_PATH } from "../src/route-probe.ts";
const main=PRIMARY_ROUTE_ORIGIN, one="https://152-175-245-117.sslip.io", two="https://152.175.245.117.nip.io", old="https://dbd-boardgame-8qky.onrender.com";
const token="abcdef0123456789".repeat(2), probe=ROUTE_PROBE_PATH+"?n="+token;
const policy=entryPolicy(main,[one,two].join(","),"1");
function invoke(handler: ReturnType<typeof createRouteProbe>, headers:Record<string,string|undefined>={}, path=probe, method="GET", peer="127.0.0.1") {
  const req={method,headers:{host:new URL(main).host,...headers},socket:{remoteAddress:peer}} as unknown as IncomingMessage;
  const result:{statusCode:number;headers:Record<string,string>;body:string}={statusCode:200,headers:{},body:""};
  const res={setHeader:(k:string,v:string)=>{result.headers[k.toLowerCase()]=v;},get statusCode(){return result.statusCode;},set statusCode(n:number){result.statusCode=n;},end:(body:string)=>{result.body=body;}} as unknown as ServerResponse;
  handler(req,res,new URL(path,main));
  return result;
}
const edge = (alias=one,ip="198.51.100.3") => ({"x-zl-verified-entry":"1","x-zl-entry-origin":alias,"x-zl-client-ip":ip});
describe("light route probe only",()=>{
  it.each([main,one,two,old])("precise CORS for %s on direct and both verified relay routes",origin=>{
    const handler=createRouteProbe(main,policy);
    for(const h of [{},edge(),edge(two)]){
      const r=invoke(handler,{...h,origin,cookie:"test-only-no-read",authorization:"Bearer test-only-no-read"});
      expect(r.statusCode).toBe(200);expect(r.body).toBe("zl-route-v1:"+token);
      expect(r.headers).toEqual({"access-control-allow-origin":origin,"cache-control":"no-store","vary":"Origin","content-type":"text/plain; charset=utf-8","x-content-type-options":"nosniff"});
    }
  });
  it.each(["null","https://evil.test","https://43-132-188-224.sslip.io.evil.test",main+"/",main+":443",main+", "+old])("does not allow %s",origin=>{
    const r=invoke(createRouteProbe(main,policy),{origin});
    expect(r.statusCode).toBe(403);expect(r.headers["access-control-allow-origin"]).toBeUndefined();expect(r.body).toBe("");
  });
  it("same-origin GET without Origin is uncredentialed public data only",()=>{
    const r=invoke(createRouteProbe(main,policy));
    expect(r.statusCode).toBe(200);expect(r.headers["access-control-allow-origin"]).toBeUndefined();expect(r.body.length).toBe(44);
  });
  it.each(["POST","HEAD","OPTIONS","PUT"])("rejects %s, no CORS credential/header/method exceptions",method=>{
    const r=invoke(createRouteProbe(main,policy),{origin:old},probe,method);
    expect(r.statusCode).toBe(405);
    expect(r.headers["access-control-allow-credentials"]).toBeUndefined();
    expect(r.headers["access-control-allow-headers"]).toBeUndefined();
    expect(r.headers["access-control-allow-methods"]).toBeUndefined();
  });
  it.each(["/route-probe/v1","/route-probe/v1?n=a","/route-probe/v1?n=%3Cscript%3E",probe+"&n="+token,probe+"&room=private"])("rejects malformed or extra query: %s",path=>{
    const r=invoke(createRouteProbe(main,policy),{},path);
    expect(r.statusCode).toBe(400);expect(r.body).toBe("");
  });
  it("rejects spoofed verified markers, untrusted alias, invalid host, noncanonical deployment",()=>{
    const h=createRouteProbe(main,policy);
    expect(invoke(h,edge(),probe,"GET","198.51.100.12").statusCode).toBe(404);
    expect(invoke(h,{"x-zl-verified-entry":"1"}).statusCode).toBe(404);
    expect(invoke(h,edge("https://evil.test")).statusCode).toBe(404);
    expect(invoke(h,{...edge(),host:new URL(one).host}).statusCode).toBe(404);
    expect(invoke(createRouteProbe(old,policy),{}).statusCode).toBe(404);
    expect(invoke(createRouteProbe(main,entryPolicy(main)),edge()).statusCode).toBe(404);
    expect(invoke(createRouteProbe(main,entryPolicy(main)),{}).statusCode).toBe(200);
  });
  it("rate limits verified client, not all backup users; alias switch does not reset, new minute does",()=>{
    let now=120000;
    const handler=createRouteProbe(main,policy,()=>now);
    for(let i=0;i<120;i++)expect(invoke(handler,{...edge(i%2?one:two),"x-forwarded-for":"192.0.2.9",origin:old}).statusCode).toBe(200);
    const limited=invoke(handler,edge(two));expect(limited.statusCode).toBe(429);expect(limited.headers["retry-after"]).toBe("60");
    expect(invoke(handler,edge(one,"198.51.100.4")).statusCode).toBe(200);
    now+=60_000;expect(invoke(handler,edge()).statusCode).toBe(200);
  });
  it("caps total in-memory requests across distinct clients",()=>{
    const handler=createRouteProbe(main,policy,()=>120000);
    for(let i=0;i<3000;i++)expect(invoke(handler,edge(one,"2001:db8::"+i.toString(16))).statusCode).toBe(200);
    expect(invoke(handler,edge(two,"2001:db8::fffe")).statusCode).toBe(429);
  });
});