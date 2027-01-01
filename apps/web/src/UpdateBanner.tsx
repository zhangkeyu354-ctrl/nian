import "./update-banner.css";
import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { receiveHistoryPacket } from "./personal-play-history.ts";
import { inDirectRoom, usePlaying } from "./update-gate.ts";
declare const __APP_VERSION__: string;

/**
 * 网站更新提示。2026-12-23 改成平滑更新（站长要求）：
 * - 服务器要重启时通过 /site 频道推送「正在更新」，连回来就自动收起，对局接着打，不用刷新；
 * - 页面每分钟、以及每次连回来时问一次版本号，和自己打开时的不一样就提示「点击更新」；
 *   一局没打完不提示，等出了总结算或回到房间。
 */
export function UpdateBanner() {
  const [newer, setNewer] = useState<string | null>(null);
  const [hidden, setHidden] = useState<string | null>(null);
  const playing = usePlaying();
  const [notice, setNotice] = useState<string | null>(null);
  // 站长发的维护广播：带倒计时，可以先收起
  type Broadcast = { id?: string; kind?: "message" | "maintenance"; title?: string; text: string; until: number };
  const [cast, setCast] = useState<Broadcast | null>(null);
  const [castHidden, setCastHidden] = useState<string | number | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!cast) return;
    const expiry = setTimeout(() => setCast(null), Math.max(0, cast.until - Date.now()));
    const tickId = cast.kind !== "message" ? setInterval(() => tick((x) => x + 1), 1000) : undefined;
    return () => { clearTimeout(expiry); clearInterval(tickId); };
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
    site.on("history:record", receiveHistoryPacket);
    let slow: ReturnType<typeof setTimeout> | undefined;
    site.on("notice", (text: string) => {
      setNotice(text);
      clearTimeout(slow);
      slow = setTimeout(() => setNotice("网站还没连上，可以刷新页面试试"), 90_000);
    });
    let dropped = false;
    site.on("disconnect", () => { dropped = true; });
    site.on("connect_error", () => { dropped = true; });
    // 只有断开后重新连上才算更新完；连着的时候收到提示不能马上收起
    site.on("connect", () => {
      if (!dropped) return;
      dropped = false;
      clearTimeout(slow);
      setNotice(null);
      check();
    });
    site.on("broadcast", (b: Broadcast | null) => setCast(b && b.until > Date.now() ? b : null));
    const onVis = () => document.visibilityState === "visible" && check();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      clearTimeout(slow);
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
  if (cast && left > 0 && castHidden !== (cast.id ?? cast.until)) {
    const m = Math.floor(left / 60000), sec = Math.floor((left % 60000) / 1000);
    return (
      <div className="update-banner is-broadcast" role={cast.kind === "message" ? "status" : "alert"} data-testid="broadcast-banner">
        <span>📢 {cast.kind === "message" && cast.title && <strong>{cast.title}：</strong>}{cast.text}{cast.kind !== "message" && <b className="update-banner-count">{m}:{String(sec).padStart(2, "0")}</b>}</span>
        <button className="update-banner-x" aria-label="收起" onClick={() => setCastHidden(cast.id ?? cast.until)}>×</button>
      </div>
    );
  }
  if (!newer || hidden === newer || playing) return null;
  return (
    <div className="update-banner" role="status" data-testid="update-banner">
      <span>{inDirectRoom(location.search) ? "网站有新版本，打完这局再更新也可以" : "网站有新版本了"}</span>
      <button onClick={() => location.reload()}>点击更新</button>
      <button className="update-banner-x" aria-label="稍后再说" onClick={() => setHidden(newer)}>
        ×
      </button>
    </div>
  );
}
