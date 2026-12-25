/**
 * 离线版：代替 node:fs，把房间存档放进 localStorage（同步读写，手机关掉网页再开也还在）。
 * 空间不够时先删最久没动的房间，再不行就只留在内存里，不让对局中断。
 */
const P = "off:f:";
const memory = new Map<string, string>();
const clean = (p: string) => p.replace(/\/+/g, "/").replace(/\/$/, "");
type Entry = { t: number; d: string };
const pack = (d: string) => Date.now().toString(36) + "|" + d;
const parse = (raw: string): Entry => { const i = raw.indexOf("|"); return { t: parseInt(raw.slice(0, i), 36), d: raw.slice(i + 1) }; };
const raw = (p: string) => { const m = memory.get(p); if (m !== undefined) return m; try { return localStorage.getItem(P + p); } catch { return null; } };
const all = () => { const out = new Set(memory.keys()); for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i)!; if (k.startsWith(P)) out.add(k.slice(P.length)); } return [...out]; };
const missing = (p: string) => Object.assign(new Error("ENOENT: " + p), { code: "ENOENT" });
function drop(p: string) { memory.delete(p); try { localStorage.removeItem(P + p); } catch { /* 忽略 */ } }
function put(p: string, value: string) {
  for (;;) {
    try { localStorage.setItem(P + p, value); memory.delete(p); return; } catch {
      const oldest = all().filter(q => q !== p && !memory.has(q)).map(q => [q, parse(raw(q)!).t] as const).sort((a, b) => a[1] - b[1])[0];
      if (!oldest) { try { localStorage.removeItem(P + p); } catch { /* 忽略 */ } memory.set(p, value); return; }
      drop(oldest[0]);
    }
  }
}
export const mkdirSync = (_p: string, _o?: unknown) => undefined;
export const existsSync = (p: string) => { p = clean(p); return raw(p) !== null || all().some(q => q.startsWith(p + "/")); };
export function readFileSync(p: string, _enc?: unknown): string { const v = raw(clean(p)); if (v === null) throw missing(p); return parse(v).d; }
/** 先写 .tmp 再改名是为了防断电写坏；localStorage 本来就是整条写入，.tmp 只放内存，省一半空间 */
export function writeFileSync(p: string, data: unknown, _o?: unknown) { p = clean(p); if (p.endsWith(".tmp")) memory.set(p, pack(String(data))); else put(p, pack(String(data))); }
export function appendFileSync(p: string, data: unknown) { p = clean(p); const v = raw(p); put(p, pack((v === null ? "" : parse(v).d) + String(data))); }
export function renameSync(a: string, b: string) { a = clean(a); const v = raw(a); if (v === null) throw missing(a); drop(a); put(clean(b), v); }
export function rmSync(p: string, o?: { force?: boolean }) { p = clean(p); const hit = all().filter(q => q === p || q.startsWith(p + "/")); if (!hit.length && !o?.force) throw missing(p); hit.forEach(drop); }
export const unlinkSync = (p: string) => rmSync(p);
export function readdirSync(p: string, o?: { withFileTypes?: boolean }): any[] {
  p = clean(p) + "/";
  const names = new Map<string, boolean>();
  for (const q of all()) if (q.startsWith(p)) { const [head, ...rest] = q.slice(p.length).split("/"); names.set(head, rest.length > 0); }
  return o?.withFileTypes ? [...names].map(([name, dir]) => ({ name, isDirectory: () => dir, isFile: () => !dir })) : [...names.keys()];
}
export function statSync(p: string) { const v = raw(clean(p)); if (v === null) throw missing(p); return { mtimeMs: parse(v).t, size: v.length, isDirectory: () => false, isFile: () => true }; }
