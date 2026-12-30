import {describe,it,expect} from "vitest";
import {entryPolicy,deployedEntryPolicy} from "../src/entry-policy.ts";

const main="https://primary.test",a="https://edge.test",b="https://other.test",proxy="192.0.2.81",client="198.51.100.32";
const enabled=entryPolicy(main,[a,b].join(","),"1");
function req(headers:Record<string,string|undefined>={},peer="127.0.0.1"){
 return {socket:{remoteAddress:peer},headers:{host:"primary.test","x-forwarded-for":proxy,"x-zl-verified-entry":"1","x-zl-entry-origin":a,"x-zl-client-ip":client,origin:a,...headers}};
}
describe("explicit backup origin trust",()=>{
 it.each(["http://edge.test","https://*.test","https://edge.test/path","https://edge.test/","https://x@y.test","null","https://edge.test:443",main])("rejects noncanonical or unsafe entry: %s",origin=>expect(()=>entryPolicy(main,origin,"1")).toThrow());
 it.each(["","0","true","192.0.2.81"])("requires an explicit verified local ingress (%s)",ip=>expect(()=>entryPolicy(main,a,ip)).toThrow());
 it("requires a canonical production origin when opted in",()=>expect(()=>entryPolicy("http://primary.test",a,"1")).toThrow());
 it("shares neither cookies nor origin trust between peers",()=>{expect(enabled.originOK(req())).toBe(true);expect(enabled.originOK(req({origin:b}))).toBe(false);expect(enabled.originOK(req({origin:main}))).toBe(false);});
 it("trusts no aliases unless enabled",()=>expect(entryPolicy(main).originOK(req())).toBe(false));
 it("validates the local reverse proxy, mTLS ingress marker, exact Host, and valid client address",()=>{
  for(const r of [req({},proxy),req({},client),req({"x-zl-verified-entry":undefined}),req({"x-zl-verified-entry":"1, 1"}),req({host:"other.test"}),req({"x-zl-client-ip":"one, two"}),req({"x-zl-entry-origin":"https://unknown.test"})]){expect(enabled.alias(r)).toBeUndefined();expect(enabled.originOK(r)).toBe(false)}
 });
 it("HTTP mutations need explicit same Origin even with a valid Referer",()=>{expect(enabled.originOK(req({origin:undefined,referer:a+"/room"}))).toBe(false);expect(enabled.originOK(req({origin:"null"}))).toBe(false)});
 it("allows same-origin legacy polling without treating unknown/missing sources as authenticated",()=>{
  for(const h of [{"sec-fetch-site":"same-origin"},{referer:a+"/?game=rr"}]) expect(enabled.originOK(req({origin:undefined,...h}),true)).toBe(true);
  for(const h of [{},{referer:main+"/"},{"sec-fetch-site":"cross-site",referer:a+"/"},{"sec-fetch-site":"cross-site",origin:a}]) expect(enabled.originOK(req({origin:undefined,...h}),true)).toBe(false);
 });
 it("separates distinct edge clients and uses only the last trusted ingress hop otherwise",()=>{
  expect(enabled.clientIP(req())).toBe(client);expect(enabled.clientIP(req({"x-zl-client-ip":"2001:db8::29"}))).toBe("2001:db8::29");
  expect(enabled.clientIP(req({"x-forwarded-for":proxy+", "+client,"x-zl-verified-entry":undefined}))).toBe(client);expect(enabled.clientIP(req({},client))).toBe(client);
 });
 it("misconfigured pilots fail without crashing the primary or accepting arbitrary Host",()=>{
  for(const primary of [main,"","not a URL"]){
   const messages:string[]=[];const policy=deployedEntryPolicy(primary,"http://bad.test","1",s=>messages.push(s));
   expect(messages.length).toBe(1);expect(policy.enabled).toBe(false);expect(policy.originOK(req())).toBe(false);
   expect(policy.originOK(req({origin:main,"x-zl-verified-entry":undefined,"x-zl-entry-origin":undefined,"x-zl-client-ip":undefined}))).toBe(primary===main);
  }
 });
 it("keeps primary-only and loopback dev independent",()=>{
  expect(entryPolicy(main).originOK(req({origin:main,"x-zl-verified-entry":undefined,"x-zl-entry-origin":undefined,"x-zl-client-ip":undefined}))).toBe(true);
  expect(entryPolicy().originOK(req({host:"localhost:3333",origin:"http://localhost:3333","x-zl-verified-entry":undefined,"x-zl-entry-origin":undefined,"x-zl-client-ip":undefined}))).toBe(true);
  expect(entryPolicy().originOK(req({host:"localhost:3333",origin:"https://foreign.test"}))).toBe(false);
 });
});
