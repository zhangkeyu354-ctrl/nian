/** 给德国心脏病的几个验收脚本起一台真服务器 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const live = new Set<ChildProcess>(); process.on("exit", () => { for (const s of live) s.kill("SIGKILL"); });
export const folder = () => { const d = mkdtempSync(join(tmpdir(), "hg-check-")); mkdirSync(join(d, "hg")); return d; };
export async function serve(dir: string, more: Record<string, string> = {}, port = 7300 + Math.floor(Math.random() * 2400)) {
  const env: Record<string, string> = { ...process.env as Record<string, string>, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", ASSET_CDN_BASE: "off", HG_DATA_DIR: join(dir, "hg"), DBD_DATA_DIR: join(dir, "dbd"), PARTY_DATA_DIR: join(dir, "party"), ...more }, log = openSync(join(dir, "server.log"), "a");
  const s = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); live.add(s); s.once("exit", () => live.delete(s)); const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 200; i++) { try { if ((await fetch(base + "/api/health")).ok) return { base, port, log: join(dir, "server.log"), stop: () => new Promise<void>(done => { s.once("exit", () => done()); s.kill("SIGKILL"); }) }; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 150)); }
  throw Error("服务器没起来，看 " + join(dir, "server.log"));
}
export const chrome = () => process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {};
