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
