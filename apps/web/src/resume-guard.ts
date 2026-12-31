/**
 * 回房保护（全站，所有游戏 + 派对房）
 *
 * 微信等内置浏览器切到后台再回来时，常会重新打开「最初点进来的地址」：
 * 开房后网页用 history.replaceState 加上的 &room=XXXX 会丢，只剩 /?game=xx，
 * 玩家就被当成新人，只能重新输昵称（触发换设备认领，自己是房主时没人能确认）。
 *
 * 做法：在房间里时，切出页面 / 定时把当前完整地址记下来；
 * 30 分钟内重新打开「同一款游戏、但没带房间号」的页面，就直接回到记下的地址（原凭证还在本机，回原座位）。
 * 玩家自己点链接离开房间（返回大厅、换游戏）时清掉记录，不会被拉回去。
 */
import { invalidRoomInvitation } from "./room-entry-intent.ts";

const KEY = "resume:last";
const WINDOW_MS = 30 * 60 * 1000;

type Last = { href: string; game: string; at: number };

const read = (): Last | null => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && typeof v.href === "string" && typeof v.game === "string" && typeof v.at === "number" ? v : null;
  } catch { return null; }
};
const forget = () => { try { localStorage.removeItem(KEY); } catch { /* 无痕模式等 */ } };

/** 当前页面属于哪个房间：返回 game 标识，不在房间里返回 null */
function roomOf(url: URL): string | null {
  const p = url.searchParams;
  if (invalidRoomInvitation(url.search)) return null;
  if (p.has("party")) return p.get("party") ? "party" : null;
  if (p.get("room")) return p.get("game") ?? "dbd";
  return null;
}

function remember() {
  const url = new URL(location.href);
  const game = roomOf(url);
  if (!game) return;
  const p = new URLSearchParams(url.search);
  p.delete("_v");
  try { localStorage.setItem(KEY, JSON.stringify({ href: url.pathname + "?" + p.toString(), game, at: Date.now() })); } catch { /* 存不下就算了 */ }
}

/** 启动时调用：需要回房就跳转并返回 true（调用方不再渲染当前页面） */
export function resumeIfDropped(): boolean {
  const url = new URL(location.href);
  const p = url.searchParams;
  const game = p.has("party") ? (p.get("party") ? null : "party") : p.get("game") && !p.has("room") ? p.get("game") : null;
  if (game) {
    const last = read();
    if (last && last.game === game && Date.now() - last.at < WINDOW_MS && last.href !== url.pathname + url.search) {
      // A malformed invitation must neither replace a good record nor
      // trap this device in a redirect to an invalid entry page.
      let previous: URL;
      try { previous = new URL(last.href, url.origin); } catch { forget(); return false; }
      if (previous.origin !== url.origin || roomOf(previous) !== game) {
        forget();
        return false;
      }
      location.replace(last.href);
      return true;
    }
  }
  return false;
}

/** 启动时调用：开始记录当前所在的房间 */
export function watchRoom() {
  remember();
  // 房号是开房后才写进地址栏的，所以切出页面、离开页面和定时都记一次
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") remember(); });
  addEventListener("pagehide", remember);
  setInterval(() => { if (document.visibilityState === "visible") remember(); }, 15_000);
  // 自己点链接去了不带房间的页面（大厅、别的游戏）＝主动离开，不再拉回
  document.addEventListener("click", (e) => {
    const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a) return;
    try {
      const to = new URL(a.href, location.href);
      if (to.origin === location.origin && !roomOf(to)) forget();
    } catch { /* 忽略 */ }
  }, true);
}
