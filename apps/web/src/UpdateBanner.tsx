import "./update-banner.css";
import { useEffect, useState } from "react";
import { io } from "socket.io-client";
declare const __APP_VERSION__: string;

/**
 * 网站更新提示（2026-11-23）：服务器要重启（部署新版本）时通过 /site 频道推送提示；
 * 页面每分钟问一次版本号，重启后版本号变了，
 * 和自己打开时的版本不一样，就在顶部提示「网站已更新，刷新一下」。
 * 联机房间和座位都存在服务器上，刷新后会回到原来的房间。
 */
export function UpdateBanner() {
  const [newer, setNewer] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // 站长发的维护广播：带倒计时，可以先收起
  const [cast, setCast] = useState<{ text: string; until: number } | null>(null);
  const [castHidden, setCastHidden] = useState(0);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!cast) return;
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [cast]);
  useEffect(() => {
    const local = __APP_VERSION__ === "local";
    const check = () => local ? undefined :
      fetch("/api/health?lite=1", { cache: "no-store" })
        .then((r) => r.json())
        .then((h) => {
          if (h?.version && h.version !== "local" && h.version !== __APP_VERSION__) setNewer(h.version);
        })
        .catch(() => {});
    check();
    const t = setInterval(check, 60000);
    // /site 频道：服务器要重启时会推送提示（这条连接不算进在线人数）
    const site = io("/site", { transports: ["websocket"] });
    site.on("notice", (text: string) => setNotice(text));
    site.on("broadcast", (b: { text: string; until: number } | null) => setCast(b && b.until > Date.now() ? b : null));
    const onVis = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
      site.close();
    };
  }, []);
  if (notice)
    return (
      <div className="update-banner is-restarting" role="alert" data-testid="restart-banner">
        <span>{notice}</span>
      </div>
    );
  const left = cast ? cast.until - Date.now() : 0;
  if (cast && left > 0 && castHidden !== cast.until) {
    const m = Math.floor(left / 60000), sec = Math.floor((left % 60000) / 1000);
    return (
      <div className="update-banner is-broadcast" role="alert" data-testid="broadcast-banner">
        <span>📢 {cast.text}<b className="update-banner-count">{m}:{String(sec).padStart(2, "0")}</b></span>
        <button className="update-banner-x" aria-label="收起" onClick={() => setCastHidden(cast.until)}>×</button>
      </div>
    );
  }
  if (!newer || hidden) return null;
  return (
    <div className="update-banner" role="status" data-testid="update-banner">
      <span>网站刚更新了新版本，刷新一下就能用上</span>
      <button onClick={() => location.reload()}>刷新</button>
      <button className="update-banner-x" aria-label="稍后再说" onClick={() => setHidden(true)}>
        ×
      </button>
    </div>
  );
}
