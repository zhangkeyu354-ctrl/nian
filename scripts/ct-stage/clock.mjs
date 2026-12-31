// 录屏时给服务器换一块表：由录屏脚本一格一格拨，画面渲染多慢都不会跟不上。node --import 引入
import crypto from "node:crypto"; import { syncBuiltinESMExports } from "node:module";
// 短片里不掷 7，免得一上来就弃牌
const rnd = crypto.randomInt; let one = null; crypto.randomInt = (...a) => { if (a.length !== 1 || a[0] !== 6) return rnd(...a); let n = rnd(6); if (one === null) { one = n; return n; } while (n + one === 5) n = rnd(6); one = null; return n; }; syncBuiltinESMExports();
const wall = setInterval, T0 = Date.now(); let now = 0, id = 0, held = false; const list = new Map();
class Timer { constructor(f, ms, a, every) { this.f = f; this.ms = Math.max(1, +ms || 0); this.a = a; this.every = every; this.id = ++id; this.refresh(); } refresh() { this.at = now + this.ms; list.set(this.id, this); return this; } ref() { return this; } unref() { return this; } hasRef() { return true; } close() { list.delete(this.id); return this; } [Symbol.toPrimitive]() { return this.id; } [Symbol.dispose]() { this.close(); } }
globalThis.setTimeout = (f, ms, ...a) => new Timer(f, ms, a, false); globalThis.setInterval = (f, ms, ...a) => new Timer(f, ms, a, true); globalThis.clearTimeout = globalThis.clearInterval = t => { if (t != null) list.delete(+t); }; Date.now = () => T0 + now;
const go = ms => { const end = now + ms; for (;;) { let t = null; for (const x of list.values()) if (x.at <= end && (!t || x.at < t.at)) t = x; if (!t) break; now = Math.max(now, t.at); if (t.every) t.at = now + t.ms; else list.delete(t.id); t.f(...t.a); } now = end; };
wall(() => { if (!held) go(20); }, 20); process.on("message", m => { held = true; go(m); process.send(0); });
