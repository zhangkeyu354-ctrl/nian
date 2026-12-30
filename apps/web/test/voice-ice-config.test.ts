import { afterEach, expect, it, vi } from "vitest";
import { createIceFetcher } from "../src/voice/ice-config.ts";
afterEach(() => vi.unstubAllGlobals());
const turn = [{urls:"turn:127.0.0.1:9?transport=tcp",username:"example",credential:"test-only"}];
const response = (servers = turn) => new Response(JSON.stringify({iceServers:servers}));
it("retrieves TURN on a browser without AbortSignal.timeout", async () => {
  vi.stubGlobal("AbortSignal", {});
  const fetcher = vi.fn(async () => response()) as unknown as typeof fetch;
  expect(await createIceFetcher(fetcher)()).toEqual(turn);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
it("shares concurrent per-hook requests, never shares between hooks or reuses completed credentials", async () => {
  let release!: (r:Response)=>void;
  const fake = vi.fn().mockImplementationOnce(()=>new Promise<Response>(r=>release=r)).mockImplementation(async()=>response([{...turn[0],credential:"fresh"}]));
  const load = createIceFetcher(fake), other = createIceFetcher(fake);
  const a=load(), b=load(), c=load(); expect(a).toBe(b); expect(b).toBe(c);
  expect(fake).toHaveBeenCalledTimes(1);
  expect(await other()).toEqual([{...turn[0],credential:"fresh"}]);
  release(response()); expect(await Promise.all([a,b,c])).toEqual([turn,turn,turn]);
  expect(await load()).toEqual([{...turn[0],credential:"fresh"}]);
  expect(fake).toHaveBeenCalledTimes(3);
});
it("times out even without AbortController, allows immediate fresh retry, does not retain late response", async () => {
  vi.stubGlobal("AbortController", undefined);
  let release!: (r:Response)=>void;
  const fake=vi.fn().mockImplementationOnce(()=>new Promise<Response>(r=>release=r)).mockImplementation(async()=>response([{...turn[0],credential:"next"}]));
  const load=createIceFetcher(fake,10);
  expect(await load()).toBeNull();
  expect(await load()).toEqual([{...turn[0],credential:"next"}]);
  release(response()); expect(fake).toHaveBeenCalledTimes(2);
});

it("cancels an abandoned document request without carrying credentials into a fresh room hook", async () => {
  let aborted=false;
  const fake=vi.fn().mockImplementationOnce((_url:string,init:RequestInit)=>new Promise<Response>((_resolve,reject)=>{
    init.signal?.addEventListener("abort",()=>{aborted=true;reject(new DOMException("abandoned","AbortError"));},{once:true});
  })).mockImplementation(async()=>response([{...turn[0],credential:"new-room"}]));
  const old=createIceFetcher(fake), next=createIceFetcher(fake);
  const pending=old();old.cancel();expect(await pending).toBeNull();expect(aborted).toBe(true);
  expect(await next()).toEqual([{...turn[0],credential:"new-room"}]);
  expect(fake).toHaveBeenCalledTimes(2);
});

it("does not start an ICE request after pagehide; a bfcache pageshow can fetch fresh credentials", async () => {
  const fetcher=vi.fn(async()=>response());
  const load=createIceFetcher(fetcher);
  load.suspend();expect(await load()).toBeNull();expect(fetcher).not.toHaveBeenCalled();
  load.resume();expect(await load()).toEqual(turn);expect(fetcher).toHaveBeenCalledTimes(1);
});

it("uses same-origin XHR, and aborting an old lookup is a normal caught result", async () => {
  const seen:string[]=[];let aborted=false,active:FakeXHR|null=null;
  class FakeXHR {
    status=200;responseText=JSON.stringify({iceServers:turn});
    onload: (()=>void)|null=null; onerror:(()=>void)|null=null; onabort:(()=>void)|null=null; ontimeout:(()=>void)|null=null;
    open(method:string,url:string){seen.push(method+" "+url);}
    send(){active=this;}
    abort(){aborted=true;this.onabort?.();}
  }
  vi.stubGlobal("XMLHttpRequest",FakeXHR);
  const load=createIceFetcher();
  let first=load();load.suspend();expect(await first).toBeNull();expect(aborted).toBe(true);
  load.resume();let renewed=load();(active as FakeXHR|null)?.onload?.();expect(await renewed).toEqual(turn);
  expect(seen).toEqual(["GET /api/voice/ice","GET /api/voice/ice"]);
});
