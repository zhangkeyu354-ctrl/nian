/**
 * 每日统计：告诉服务器「这台设备今天来过」。编号是随机的，不含任何个人信息；失败不影响任何功能。
 * 编号和第一次来的日期同时放在 cookie 和 localStorage：微信有时会清掉其中一个。
 * 必须在建立游戏连接之前调用，连接会带上 cookie，服务器才知道是哪台设备在玩。
 */
const DEVICE = "site:device", FIRST = "site:first";
const ID = /^[a-z0-9]{16,40}$/i, DATE = /^\d{4}-\d\d-\d\d$/;
/** 东京时间的今天，和服务器一致 */
const tokyoDay = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

function device() {
  const [cookieId, cookieFirst] = (document.cookie.split("; ").find((p) => p.startsWith("zl_d="))?.slice(5) ?? "").split(".");
  let id: string | null = null, first: string | null = null;
  try { id = localStorage.getItem(DEVICE); first = localStorage.getItem(FIRST); } catch { /* 不让存 */ }
  if (ID.test(cookieId ?? "")) { id = cookieId!; first = cookieFirst || first; }
  // 有编号但没记日期的，是加这个日期之前就来过的老设备
  if (id && ID.test(id)) first = first && DATE.test(first) ? first : "old";
  else {
    id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");
    first = tokyoDay();
  }
  try { localStorage.setItem(DEVICE, id); localStorage.setItem(FIRST, first); } catch { /* 不让存 */ }
  // 服务器收到后会再写一遍，苹果手机上能留得更久；所以已经有了就不覆盖
  if (cookieId !== id) document.cookie = `zl_d=${id}.${first}; path=/; max-age=34560000; SameSite=Lax`;
  return { d: id, f: first };
}

export function watchVisits() {
  let sent = "";
  const visit = () => {
    const today = tokyoDay();
    if (document.hidden || sent === today) return;
    sent = today;
    try {
      const body = JSON.stringify(device());
      if (!navigator.sendBeacon?.("/api/ping", body)) void fetch("/api/ping", { method: "POST", body, keepalive: true }).catch(() => {});
    } catch { /* 统计失败不影响使用 */ }
  };
  try { device(); } catch { /* 同上 */ }
  visit();
  // 页面开着过了零点，或第二天从后台切回来，不刷新也要算第二天来过
  document.addEventListener("visibilitychange", visit);
  setInterval(visit, 60_000);
}
