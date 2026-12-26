import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

/** 直接发原始请求，fetch 会先把坏地址改好 */
const raw = (port: number, path: string) => new Promise<string>((done, fail) => {
  let text = "";
  const s = connect(port, "127.0.0.1", () => s.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
  s.on("data", (d) => (text += d)).on("end", () => done(text)).on("error", fail);
});

it("写坏的地址只回 400，服务器不会退出", async () => {
  const port = await new Promise<number>((done) => { const s = createServer().listen(0, "127.0.0.1", () => { const p = (s.address() as { port: number }).port; s.close(() => done(p)); }); });
  const data = mkdtempSync(join(tmpdir(), "bad-url-"));
  const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { stdio: "ignore", env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DBD_DATA_DIR: join(data, "rooms"), ASSET_CDN_BASE: "off", RENDER_EXTERNAL_URL: "" } });
  try {
    const ok = () => fetch(`http://127.0.0.1:${port}/api/health?lite=1`).then((r) => r.status, () => 0);
    for (let i = 0; i < 150 && (await ok()) !== 200; i++) await new Promise((r) => setTimeout(r, 200));
    for (const path of ["/%", "/assets/%E4%", "//"]) expect(await raw(port, path), path).toMatch(/^HTTP\/1\.1 400/);
    expect(await ok()).toBe(200);
  } finally {
    server.kill("SIGKILL");
    rmSync(data, { recursive: true, force: true });
  }
}, 40_000);
