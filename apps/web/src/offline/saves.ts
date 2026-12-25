import { ROOT } from "./clock.ts";
import { existsSync, readdirSync, rmSync, statSync } from "./shim/fs.ts";

const KEY = "off:last:";
const file = (game: string, code: string) => `${ROOT}/${game}/${code}.json`;
/** 上次那桌的房号；存档已经不在就当没有 */
export function lastTable(game: string): string | null {
  const code = localStorage.getItem(KEY + game);
  return code && existsSync(file(game, code)) ? code : null;
}
export function rememberTable(game: string) {
  const save = () => { const code = new URLSearchParams(location.search).get("room")?.toUpperCase(); if (code) try { localStorage.setItem(KEY + game, code); } catch { /* 忽略 */ } };
  save(); setInterval(save, 1000); addEventListener("pagehide", save);
}
/** 每款只留最近几桌，免得越攒越多把手机给网页的空间占满 */
export function trimRooms(game: string, keep = 3) {
  const dir = `${ROOT}/${game}`, last = localStorage.getItem(KEY + game), open = new URLSearchParams(location.search).get("room")?.toUpperCase();
  (readdirSync(dir) as string[]).filter(f => /^[A-Z0-9]{4,8}\.json$/.test(f) && f !== last + ".json" && f !== open + ".json")
    .map(f => ({ f, t: statSync(`${dir}/${f}`).mtimeMs })).sort((a, b) => b.t - a.t).slice(keep).forEach(({ f }) => rmSync(`${dir}/${f}`, { force: true }));
}
