import React, { Suspense, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import "../style.css";
import "../visuals.css";
import "../feel/feel.css";
import { CrashGuard } from "../CrashGuard.tsx";
import { installNicknameBridge } from "../nickname.ts";
import { installSiteSound } from "../feel/site-sound.ts";
import { FeelToastHost } from "../feel/toast.tsx";
import { SettingsProvider } from "../Settings.tsx";
import { ROOT, startClock } from "./clock.ts";
import { OFFLINE_GAMES } from "./games.ts";
import { OfflineHall } from "./OfflineHall.tsx";
import { rememberTable, trimRooms } from "./saves.ts";
import { invalidRoomInvitation } from "../room-entry-intent.ts";
import { localServer } from "./shim/socket.ts";

// 有些游戏把座位凭证放在 sessionStorage，手机一关网页就没了。离线版统一放进 localStorage，重开还是原来的座位
try { Object.defineProperty(window, "sessionStorage", { value: localStorage, configurable: true }); } catch { /* 老浏览器：照原样 */ }
installNicknameBridge();
installSiteSound();
if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/offline/sw.js", { scope: "/offline/", updateViaCache: "none" }).catch(() => {});

const id = new URLSearchParams(location.search).get("game"), game = OFFLINE_GAMES.find(g => g.id === id);
const badSavedRoom = !!game && invalidRoomInvitation(location.search);
const InvalidSavedRoom = () => <main className="lobby room-flow"><section className="setup"><h1>存档链接无效</h1><p role="alert">房间号缺失或格式不正确，请回离线大厅选择存档。</p><a href="/offline/">返回离线大厅</a></section></main>;
let Page: ComponentType = badSavedRoom ? InvalidSavedRoom : OfflineHall;
if (game && !badSavedRoom) {
  trimRooms(game.id);
  startClock();
  const [attach, page] = await Promise.all([game.room(), game.page()]);
  attach(localServer as never, `${ROOT}/${game.id}`, { maxRooms: 50, idleMs: 365 * 86400_000 });
  rememberTable(game.id);
  Page = page;
}
createRoot(document.getElementById("root")!).render(
  <CrashGuard><FeelToastHost /><SettingsProvider><Suspense fallback={null}><Page /></Suspense></SettingsProvider></CrashGuard>,
);
import "../board-visuals.css";
import "../mobile-game.css";
