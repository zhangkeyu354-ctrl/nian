import { createServer } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { createSecurityObservation } from "../src/security-observation.ts";

const open = (settings: Partial<Parameters<typeof createSecurityObservation>[0]> = {}) => {
  const warnings: string[] = [];
  const module = createSecurityObservation({
    enabled: true, trustedOrigins: ["https://game.example", "https://backup.example"],
    assetCdnBase: "https://cdn.example/nian", warn: s => warnings.push(s), ...settings,
  });
  return { module, warnings };
};
describe("server redirect observation", () => {
  it.each([301, 302, 303, 307, 308])("detects external %s", status => {
    const { module, warnings } = open(); module.observe(status, "https://evil.invalid/path?secret=x");
    expect(module.snapshot()).toMatchObject({ redirects: 1, unexpectedRedirects: 1 });
    expect(warnings[0]).toContain("https://evil.invalid");
    expect(warnings[0]).not.toContain("secret");
  });
  it.each([200, 304, 400, 500])("ignores non-redirect %s", status => {
    const { module } = open(); module.observe(status, "https://evil.invalid");
    expect(module.snapshot().redirects).toBe(0);
  });
  it.each(["/", "/?room=private", "rooms", "#anchor", "https://backup.example/path",
    "https://game.example:443", "https://cdn.example/nian/assets/x.png"])("allows legitimate target %s", url => {
    const { module } = open(); module.observe(302, url); expect(module.snapshot().unexpectedRedirects).toBe(0);
  });
  it.each(["//other.invalid", "//local.invalid", "https://cdn.example/nian/assets-other/x", "javascript:evil",
    "https://user:token@game.example", "http://game.example", "https://game.example.evil.invalid", "https://game.example\\@other.invalid", ""])("reports suspicious target %s", url => {
    const { module, warnings } = open(); module.observe(302, url);
    expect(module.snapshot().unexpectedRedirects).toBe(1);
    expect(warnings[0]).not.toContain("token");
  });
  it("limits logs without losing counters and resets window", () => {
    let now = 1;
    const { module, warnings } = open({ now: () => now });
    for (let i=0;i<10;i++) module.observe(302,"https://elsewhere.invalid");
    expect(warnings).toHaveLength(5);
    expect(module.snapshot().unexpectedRedirects).toBe(10);
    now += 60000; module.observe(302, "https://elsewhere.invalid");
    expect(warnings).toHaveLength(6);
  });
  it("off means completely inactive", () => {
    const { module, warnings } = open({ enabled: false, hstsTrial: true });
    module.observe(302,"https://x.invalid"); expect(warnings).toHaveLength(0);
    expect(module.snapshot()).toMatchObject({ mode:"off", hstsTrial:false, redirects:0 });
  });
});
const closers: (() => Promise<void>)[] = [];
afterEach(async () => { while (closers.length) await closers.pop()!(); });
async function http(hstsTrial = false, enabled = true) {
  const { module } = open({ hstsTrial, enabled });
  const server = createServer((req,res) => {
    module.attachResponse(res, req.url!);
    if (module.handleReport(req,res,req.url!)) return;
    if (req.url === "/external") { res.writeHead(302, { Location: "https://outside.invalid?secret=x" }); res.end(); return; }
    if (req.url === "/cached") { res.writeHead(304, { Location:"https://outside.invalid" }); res.end(); return; }
    if (req.url === "/asset.js") { res.end("asset"); return; }
    module.applyHtmlHeaders(res); res.end("game");
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  closers.push(() => new Promise(resolve => { server.closeAllConnections(); server.close(() => resolve()); }));
  return { module, url: "http://127.0.0.1:" + (server.address() as {port:number}).port };
}
describe("HTTP integration and privacy", () => {
  it("allows game and asset, report-only and no HSTS by default", async () => {
    const {url} = await http();
    const game = await fetch(url);
    expect(game.headers.get("content-security-policy-report-only")).toContain("report-uri /api/security/csp-report");
    expect(game.headers.get("content-security-policy")).toBeNull();
    expect(game.headers.get("strict-transport-security")).toBeNull(); expect(await game.text()).toBe("game");
    const asset = await fetch(url+"/asset.js"); expect(asset.headers.get("content-security-policy-report-only")).toBeNull();
  });
  it("captures actual header overload and ignores cached response", async () => {
    const {module,url} = await http();
    const r = await fetch(url+"/external",{redirect:"manual"}); expect(r.status).toBe(302);
    await fetch(url+"/cached",{redirect:"manual"}); expect(module.snapshot()).toMatchObject({redirects:1,unexpectedRedirects:1});
  });
  it("enables only short HSTS when separately enabled", async () => {
    const {url} = await http(true); expect((await fetch(url)).headers.get("strict-transport-security")).toBe("max-age=300");
  });
  it("does not change default response or expose report route when disabled", async () => {
    const {url} = await http(true,false);
    const r=await fetch(url);
    expect(r.headers.get("content-security-policy-report-only")).toBeNull();
    expect(r.headers.get("strict-transport-security")).toBeNull();
  });
  it("discards private URL and nonstandard strings", async () => {
    const {module,url} = await http();
    const endpoint = url+"/api/security/csp-report";
    const send = (body: unknown) => fetch(endpoint,{method:"POST",headers:{"content-type":"application/csp-report"},body:JSON.stringify(body)});
    expect((await send({"csp-report":{"effective-directive":"script-src","document-uri":"https://game.example/?room=PRIVATE"}})).status).toBe(204);
    expect((await send({"csp-report":{"effective-directive":"private-user-id"}})).status).toBe(400);
    expect(module.snapshot().directives).toEqual({"script-src":1});
    expect(JSON.stringify(module.snapshot())).not.toContain("PRIVATE");
  });
  it("rejects oversized and unsupported reports", async () => {
    const {url} = await http();
    const endpoint = url+"/api/security/csp-report";
    expect((await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:"x".repeat(8193)})).status).toBe(413);
    expect((await fetch(endpoint,{method:"POST",body:"hello"})).status).toBe(415);
    expect((await fetch(endpoint)).status).toBe(405);
  });
  it("bounds global report frequency and does not store raw reports", async () => {
    const {module,url} = await http();
    const endpoint = url+"/api/security/csp-report";
    for (let i=0;i<60;i++) expect((await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:'{"effective-directive":"img-src"}'})).status).toBe(204);
    expect((await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:'{"effective-directive":"img-src"}'})).status).toBe(429);
    expect(module.snapshot()).toMatchObject({cspReports:60,droppedReports:1,directives:{"img-src":60}});
  });
});
