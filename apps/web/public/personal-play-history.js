// Browser-local record slices. The server's boot epoch isolates counters across
// updates; repeated packets or multiple open tabs cannot add the same time twice.
const prefix = "hall:history:v1:";
export function saveHistoryPacket(p) {
  if (!p || typeof p.id !== "string" || typeof p.epoch !== "string" ||
      !/^[\da-f-]{36}$/i.test(p.id) || !/^[\da-f-]{36}$/i.test(p.epoch) ||
      typeof p.game !== "string" || !/^[a-z-]{1,24}$/.test(p.game) ||
      !Number.isFinite(p.startedAt) || !Number.isFinite(p.at) || !Number.isFinite(p.ms) ||
      p.ms < 0 || p.ms > 48 * 3600000 || p.at < p.startedAt ||
      !["active", "finished", "interrupted"].includes(p.status)) return;
  try {
    const key = prefix + p.id + ":" + p.epoch;
    const old = JSON.parse(localStorage.getItem(key) || "null");
    if (old && (old.at > p.at || old.ms > p.ms || old.status === "finished")) return;
    localStorage.setItem(key, JSON.stringify(p));
    if (!old) {
      const game = p.game === "cs" ? "crime-scene" : p.game;
      try {
        const recent = JSON.parse(localStorage.getItem("hall:recent") || "[]");
        localStorage.setItem("hall:recent", JSON.stringify([game, ...(Array.isArray(recent) ? recent : []).filter(x => x !== game)].slice(0, 4)));
      } catch {}
    }
    window.dispatchEvent(new Event("personal-history-changed"));
  } catch { /* Browser privacy settings / quota must never interrupt a game. */ }
}

// The old standalone Clever entry does not mount React's visit.ts.
export function ensureHistoryDevice() {
  try {
    const existing = (document.cookie.split("; ").find(p => p.startsWith("zl_d=")) || "").slice(5);
    if (/^[a-z0-9]{16,40}\./i.test(existing)) return;
    let id = localStorage.getItem("site:device");
    let first = localStorage.getItem("site:first");
    if (!/^[a-z0-9]{16,40}$/i.test(id || "")) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2,"0")).join("");
      first = new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10);
    }
    if (!/^\d{4}-\d\d-\d\d$/.test(first || "")) first = "old";
    localStorage.setItem("site:device", id); localStorage.setItem("site:first", first);
    document.cookie = "zl_d=" + id + "." + first + "; path=/; max-age=34560000; SameSite=Lax";
  } catch { /* no storage permission */ }
}
