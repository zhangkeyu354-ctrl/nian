import { io } from "socket.io-client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { GameHall, MyPage } from "./GameHall.tsx";
import { PublicLobby, isWaiting, type Room } from "./PublicLobby.tsx";
import { haptic } from "./feel/index.ts";
import { Icon } from "./PartyShell.tsx";

type Tab = "games" | "public" | "me";
const ORDER: Tab[] = ["games", "public", "me"];
const tabOf = (): Tab => { const v = new URLSearchParams(location.search).get("view"); return v === "public" ? "public" : v === "me" ? "me" : "games"; };

export function HallNav() {
  const [tab, setTab] = useState<Tab>(tabOf);
  // 切页签时内容从对应方向滑进来；第一次打开不演
  const last = useRef(tab), slide = useRef("");
  if (last.current !== tab) { slide.current = ORDER.indexOf(tab) > ORDER.indexOf(last.current) ? "from-right" : "from-left"; last.current = tab; }
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const fetching = useRef(false), pendingRefresh = useRef(false);
  const refresh = useCallback(async () => {
    if (document.hidden) return;
    if (fetching.current) { pendingRefresh.current = true; return; }
    fetching.current = true;
    try {
      do {
        pendingRefresh.current = false;
        const response = await fetch("/api/party/public", { cache: "no-store" });
        if (response.ok) setRooms((await response.json()).rooms);
      } while (pendingRefresh.current && !document.hidden);
    } catch { setRooms(current => current ?? []); }
    finally { fetching.current = false; }
  }, []);
  useEffect(() => {
    const pop = () => setTab(tabOf());
    addEventListener("popstate", pop);
    document.addEventListener("visibilitychange", refresh);
    void refresh();
    const watcher = io({ autoConnect: false });
    const subscribe = () => { watcher.emit("party:public-watch"); void refresh(); };
    watcher.on("connect", subscribe);
    watcher.on("party:public-changed", refresh);
    watcher.connect();
    const timer = setInterval(refresh, 30_000);
    return () => {
      removeEventListener("popstate", pop);
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
      watcher.off("connect", subscribe); watcher.off("party:public-changed", refresh); watcher.disconnect();
    };
  }, [refresh]);
  const waiting = rooms?.filter(room => isWaiting(room) && room.occupied < room.capacity).length ?? 0;
  return <div className="hall-with-nav">
    <div key={tab} className={"hall-view " + slide.current}>{tab === "public" ? <PublicLobby rooms={rooms} refresh={refresh} /> : tab === "me" ? <MyPage publicRooms={rooms ?? []} /> : <GameHall publicRooms={rooms ?? []} />}</div>
    <nav className="hall-tabs" aria-label="大厅导航">
      {([["游戏", "/", "grid", "games"], ["房间大厅", "/?view=public", "users", "public"], ["我的", "/?view=me", "me", "me"]] as const).map(([label, url, icon, key], index) => {
        const active = key === tab;
        return <button key={url} type="button" className={active ? "on" : ""} aria-current={active ? "page" : undefined} onClick={() => {
          if (active) return;
          haptic("tap");
          history.pushState(null, "", url);
          window.scrollTo(0, 0); // 游戏页会在显示后回到自己上次的位置
          setTab(key);
        }}><i className="hall-tab-ico">{icon === "me" ? <svg className="party-icon" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5c1.2-3.8 4.2-5.5 7.5-5.5s6.3 1.7 7.5 5.5" /></svg> : <Icon name={icon} />}{index === 1 && waiting > 0 && <span aria-label={waiting + " 个房间在等人"}>{waiting}</span>}</i>{label}</button>;
      })}
    </nav>
  </div>;
}
