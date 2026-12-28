import { getAccount, accountPending } from "./account.ts";
/**
 * 「我的」页的游玩记录，只存在这台设备上，不上传。
 * - 房间里玩：结算时记一局。
 * - 单独开的游戏房：各游戏没有统一的结算信号，在房里待满 2 分钟记一局，同一个房号只记一次。
 */
const KEY = "hall:plays";
const STAY = 120_000, STEP = 10_000;
export interface PlayLog { total: number; games: Record<string, number>; seen: string[] }

export function readPlays(): PlayLog {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (v && typeof v.total === "number" && v.games && typeof v.games === "object" && Array.isArray(v.seen)) return v;
  } catch { /* 坏数据当作没有 */ }
  return { total: 0, games: {}, seen: [] };
}
/** 记一局；同一个 round 只记一次。返回这次有没有记上。 */
export function recordPlay(game: string, round: string): boolean {
  // This legacy guest estimate is not a cloud record; don't leave signed-in activity on a shared browser.
  if (getAccount() || accountPending()) return false;
  const id = game === "cs" ? "crime-scene" : game;
  const log = readPlays(), key = id + ":" + round;
  if (log.seen.includes(key)) return false;
  const next: PlayLog = { total: log.total + 1, games: { ...log.games, [id]: (log.games[id] ?? 0) + 1 }, seen: [...log.seen, key].slice(-200) };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    const recent: unknown = JSON.parse(localStorage.getItem("hall:recent") ?? "[]");
    localStorage.setItem("hall:recent", JSON.stringify([id, ...(Array.isArray(recent) ? recent : []).filter((x) => x !== id)].slice(0, 4)));
  } catch { return false; }
  return true;
}
export function favoriteGame(log: PlayLog): string | null {
  return Object.entries(log.games).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
/** 单独开的游戏房：页面开着且看得见时累计时间。 */
export function watchSoloRoom(): void {
  let room = "", stayed = 0;
  const timer = setInterval(() => {
    const q = new URLSearchParams(location.search);
    const code = q.get("room"), game = q.get("game") ?? (q.has("online") || code ? "dbd" : null);
    if (q.has("party") || q.has("mock") || !code || !game || document.hidden) return;
    const now = game + ":" + code;
    if (now !== room) { room = now; stayed = 0; }
    stayed += STEP;
    if (stayed === STAY) recordPlay(game, code);
  }, STEP);
  addEventListener("pagehide", (e) => { if (!e.persisted) clearInterval(timer); });
}
