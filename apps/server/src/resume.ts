import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * 平滑更新（2026-12-23，站长要求）：更新网站时对局不丢，重启后接着打。
 * 房间本来就每步存盘、启动时读回。这里补三件事：
 * 1. 记住停机的时刻；启动时把存档里的时间整体往后推「停了多久」，等于对局暂停，倒计时不会白白走掉。
 * 2. 存档放在不会清空的硬盘上以后，读不回来的旧文件没人删，这里清掉放了太久的。
 * 3. 房间还在、但里面那局没读回来时，把大家带回房间，不留在打不开的牌桌上（见 party.ts 的 releaseLost）。
 */
const MARK = "restart.json";
/** 停得太久（比如停了一晚上）就不算「更新」，时间照常走 */
const MAX_PAUSE_MS = 30 * 60_000;
/** 服务器起来以后，页面还要几秒才连回来 */
const RECONNECT_MS = 4_000;
const DAY = 24 * 3600_000;
const STALE_MS = 3 * DAY;
const ROOM_FILE = /^[A-Z0-9]{4,8}\.json(\.ink)?$/;

/** 每隔几秒记一次「现在还开着」；这样就算没收到停机通知，也知道是什么时候停的 */
export function markAlive(root: string, now = Date.now()) {
  try {
    mkdirSync(root, { recursive: true });
    writeFileSync(join(root, MARK + ".tmp"), JSON.stringify({ at: now }));
    renameSync(join(root, MARK + ".tmp"), join(root, MARK));
  } catch (error) { console.warn("记录停机时刻失败", String(error)); }
}

/** 停机时刻前后一天内的毫秒数都当作时间；随机种子不能动，否则牌局会变 */
export function shiftTimes(value: unknown, at: number, by: number, key = ""): unknown {
  if (typeof value === "number") return !/seed/i.test(key) && Number.isInteger(value) && Math.abs(value - at) < DAY ? value + by : value;
  if (Array.isArray(value)) return value.map(item => shiftTimes(item, at, by, key));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, item]) => [k, shiftTimes(item, at, by, k)]));
  return value;
}

/** 必须在各游戏读存档之前调用。返回停了多久（毫秒），0 表示不需要补时间。 */
export function resumeSaves(root: string, now = Date.now()): number {
  let at = 0;
  try { at = Number(JSON.parse(readFileSync(join(root, MARK), "utf8")).at) || 0; } catch { /* 第一次启动 */ }
  rmSync(join(root, MARK), { force: true });
  const gap = now - at, paused = at > 0 && gap > 0 && gap < MAX_PAUSE_MS;
  let dirs: string[] = [];
  try { dirs = readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory() && /(^|-)rooms$/.test(d.name)).map(d => join(root, d.name)); } catch { return 0; }
  for (const dir of dirs) for (const name of readdirSync(dir)) {
    if (!ROOM_FILE.test(name)) continue;
    const path = join(dir, name);
    try {
      if (now - statSync(path).mtimeMs > STALE_MS) { rmSync(path, { force: true }); continue; }
      if (!paused || !name.endsWith(".json")) continue;
      const text = readFileSync(path, "utf8");
      const next = JSON.stringify(shiftTimes(JSON.parse(text), at, gap + RECONNECT_MS));
      if (next === text) continue;
      writeFileSync(path + ".tmp", next, { mode: 0o600 });
      renameSync(path + ".tmp", path);
    } catch { /* 坏存档留给各游戏自己跳过 */ }
  }
  return paused ? gap : 0;
}
