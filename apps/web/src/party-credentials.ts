// 派对房身份的备份：localStorage 之外再存一份 cookie。
// 微信等内置浏览器有时会清掉 localStorage，或者「刷新」时回到最初打开的链接，
// 只靠 localStorage 会被当成新玩家（名字后面多出 2、3）或房主刷新后又开了一个新房。
const DAY = 86400;
const readCookie = (key: string) => {
  try {
    const hit = document.cookie.split("; ").find(part => part.startsWith(key + "="));
    return hit ? decodeURIComponent(hit.slice(key.length + 1)) : null;
  } catch { return null; }
};
const writeCookie = (key: string, value: string | null, maxAge = DAY) => {
  try { document.cookie = `${key}=${value === null ? "" : encodeURIComponent(value)}; path=/; max-age=${value === null ? 0 : maxAge}; SameSite=Lax`; } catch { /* ignore */ }
};
const ls = {
  get: (key: string) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* ignore */ } },
  remove: (key: string) => { try { localStorage.removeItem(key); } catch { /* ignore */ } },
};
const cookieKey = (code: string) => "zl_p_" + code.toUpperCase().replace(/[^A-Z0-9]/g, "");

export function partyToken(code: string): string | null {
  const key = "party:" + code;
  const stored = ls.get(key);
  if (stored) return stored;
  const backup = readCookie(cookieKey(code));
  if (backup) ls.set(key, backup);
  return backup;
}
export function savePartyToken(code: string, token: string) {
  ls.set("party:" + code, token);
  writeCookie(cookieKey(code), token);
}
export function forgetPartyToken(code: string) {
  ls.remove("party:" + code);
  writeCookie(cookieKey(code), null);
  if (lastCreatedParty() === code) writeCookie("zl_pnew", null);
}
export function partyName(): string | null {
  const stored = ls.get("party-name");
  if (stored) return stored;
  const backup = readCookie("zl_pname");
  if (backup) ls.set("party-name", backup);
  return backup;
}
export function savePartyName(name: string) {
  ls.set("party-name", name);
  writeCookie("zl_pname", name, 365 * DAY);
}
/**
 * 房主开房：大厅的「开房间」链接点击时会带上一次性的 t（见 stampNewPartyLinks）。
 * 开好房后记住 t → 房号；微信「刷新」回到最初的 /?party=new&t=… 时，按同一个 t 回原房间，而不是再开一个新房。
 */
export function rememberCreatedParty(stamp: string, code: string) { if (stamp) writeCookie("zl_pnew", stamp + ":" + code, 12 * 3600); }
export function createdPartyFor(stamp: string): string | null {
  if (!stamp) return null;
  const saved = readCookie("zl_pnew");
  if (!saved) return null;
  const [t, code] = saved.split(":");
  return t === stamp && code ? code : null;
}
function lastCreatedParty() { return readCookie("zl_pnew")?.split(":")[1] ?? null; }
export function stampNewPartyLinks() {
  document.addEventListener("click", event => {
    const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || url.searchParams.get("party")?.toLowerCase() !== "new") return;
    url.searchParams.set("t", Date.now().toString(36));
    link.href = url.pathname + url.search;
  }, true);
}

/**
 * 全站座位凭证备份（2026-12-13）：各游戏把座位 token 存在 localStorage（如 `lt-seat-ABCD`、`itb-token-ABCD`、`rk:ABCD`），
 * 微信清掉 localStorage 后再进房间就会被当成新玩家，出现第二、第三个自己。
 * 这里在 localStorage 层统一给这类键加一份 cookie 备份（1 天），读不到时从 cookie 找回；昵称也备份，免得变成随机名。
 */
const SEAT_KEY = /^(?:[a-z]{2,5}-(?:seat|token)-[A-Z0-9]{4,8}|party:[A-Z0-9]{4,8}|[a-z][a-z-]{1,11}:[A-Z0-9]{4,8}|zl:nickname)$/;
const seatCookie = (key: string) => "zl_s_" + key.replace(/[^A-Za-z0-9]/g, "_");
let seatBackupInstalled = false;
export function installSeatBackup() {
  if (seatBackupInstalled || typeof Storage === "undefined") return;
  seatBackupInstalled = true;
  let store: Storage;
  try { store = localStorage; } catch { return; }
  const proto = Object.getPrototypeOf(store) as Storage;
  const get = proto.getItem, set = proto.setItem, remove = proto.removeItem;
  proto.getItem = function (this: Storage, key: string) {
    const value = get.call(this, key);
    if (value !== null || this !== store || !SEAT_KEY.test(key)) return value;
    const backup = readCookie(seatCookie(key));
    if (backup) { try { set.call(this, key, backup); } catch { /* ignore */ } }
    return backup;
  };
  proto.setItem = function (this: Storage, key: string, value: string) {
    set.call(this, key, value);
    if (this === store && SEAT_KEY.test(key)) writeCookie(seatCookie(key), String(value), key === "zl:nickname" ? 365 * DAY : DAY);
  };
  proto.removeItem = function (this: Storage, key: string) {
    remove.call(this, key);
    if (this === store && SEAT_KEY.test(key)) writeCookie(seatCookie(key), null);
  };
}
