import { shiftTimes } from "../../../server/src/resume.ts";
import { readdirSync, readFileSync, writeFileSync } from "./shim/fs.ts";

/**
 * 手机切到后台、锁屏、关掉网页时，牌局要停住，不能让倒计时走完、电脑替人出牌。
 * 房间代码里的定时器在构建时换成这里的（见 vite.offline.config.ts）：切到后台就先不执行。
 * 离开久了回来就重新打开这一页，重开时把存档里的时间整体往后推，等于按了暂停。
 */
export const ROOT = "/rooms";
const MARK = "off:alive";
const RELOAD_MS = 8_000;
type Timer = { id: ReturnType<typeof setTimeout>; dead: boolean; unref(): Timer; ref(): Timer; hasRef(): boolean };
let paused = false;
const held: (() => void)[] = [];
const run = (t: Timer, f: () => void) => { const go = () => { if (!t.dead) f(); }; if (paused) held.push(go); else go(); };
const timer = (): Timer => { const t: Timer = { id: 0 as never, dead: false, unref: () => t, ref: () => t, hasRef: () => false }; return t; };
const clear = (t: Timer | null | undefined) => { if (t) { t.dead = true; clearTimeout(t.id); clearInterval(t.id); } };
(globalThis as any).__room = {
  setTimeout: (f: (...a: any[]) => void, ms = 0, ...a: any[]) => { const t = timer(); t.id = setTimeout(() => run(t, () => f(...a)), Math.min(ms, 2 ** 31 - 1)); return t; },
  setInterval: (f: () => void, ms = 0) => { const t = timer(); t.id = setInterval(() => run(t, f), ms); return t; },
  clearTimeout: clear, clearInterval: clear,
};
const mark = () => { try { localStorage.setItem(MARK, String(Date.now())); } catch { /* 忽略 */ } };

export function startClock() {
  const at = Number(localStorage.getItem(MARK)) || 0, gap = Date.now() - at;
  if (at && gap > 0) for (const dir of readdirSync(ROOT) as string[]) for (const name of readdirSync(`${ROOT}/${dir}`) as string[]) {
    const path = `${ROOT}/${dir}/${name}`;
    try { const text = readFileSync(path), next = JSON.stringify(shiftTimes(JSON.parse(text), at, gap + 1500)); if (next !== text) writeFileSync(path, next); } catch { /* 坏存档留给游戏自己跳过 */ }
  }
  mark();
  let left = 0;
  setInterval(() => { if (!paused) mark(); }, 1000);
  const hide = () => { if (!paused) { paused = true; left = Date.now(); mark(); } };
  const show = () => {
    if (!paused) return;
    if (Date.now() - left > RELOAD_MS) { location.reload(); return; }
    paused = false; held.splice(0).forEach(f => f());
  };
  document.addEventListener("visibilitychange", () => (document.hidden ? hide() : show()));
  window.addEventListener("pagehide", hide);
  window.addEventListener("pageshow", () => { if (!document.hidden) show(); });
}
