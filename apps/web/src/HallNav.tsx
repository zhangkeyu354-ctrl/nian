import { io } from "socket.io-client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { GameHall, MyPage } from "./GameHall.tsx";
import { PublicLobby, isWaiting, type Room } from "./PublicLobby.tsx";
import { haptic } from "./feel/index.ts";

type Tab = "games" | "public" | "me";
const ORDER: Tab[] = ["games", "public", "me"];
const tabOf = (): Tab => { const v = new URLSearchParams(location.search).get("view"); return v === "public" ? "public" : v === "me" ? "me" : "games"; };

/** 没选中是线条，选中变实心 */
function TabIcon({ tab }: { tab: Tab }) {
  return <svg width="25" height="25" viewBox="0 0 24 24" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {tab === "games" ? <><rect x="3.5" y="5.5" width="11" height="15" rx="2.6" transform="rotate(-8 9 13)" /><path d="m13.6 4.2 4.9 1.1a2.4 2.4 0 0 1 1.8 2.9l-2.1 9.3" fill="none" /></>
      : tab === "public" ? <><circle cx="9" cy="8" r="3.6" /><path d="M2.6 19.6c.5-3.7 3-5.8 6.4-5.8s5.9 2.1 6.4 5.8Z" /><path d="M15.8 4.9a3.4 3.4 0 0 1 0 6.3M17.8 14.3c2 .7 3.3 2.5 3.7 5.3" fill="none" /></>
      : <><circle cx="12" cy="7.8" r="4.1" /><path d="M4.2 20.2c.6-4 3.7-6.2 7.8-6.2s7.2 2.2 7.8 6.2Z" /></>}
  </svg>;
}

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
    // 通知里带着最新名单，直接用；没带就去查一次
    const changed = (value?: { rooms?: Room[] }) => { if (Array.isArray(value?.rooms)) setRooms(value.rooms); else void refresh(); };
    watcher.on("party:public-changed", changed);
    watcher.connect();
    const timer = setInterval(refresh, 30_000);
    return () => {
      removeEventListener("popstate", pop);
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
      watcher.off("connect", subscribe); watcher.off("party:public-changed", changed); watcher.disconnect();
    };
  }, [refresh]);
  // 顶栏贴在屏幕上方；往下滚了才加底色
  useEffect(() => {
    const root = document.documentElement;
    const mark = () => root.toggleAttribute("data-hall-scrolled", window.scrollY > 6);
    mark();
    addEventListener("scroll", mark, { passive: true });
    return () => { removeEventListener("scroll", mark); root.removeAttribute("data-hall-scrolled"); };
  }, []);
  const waiting = rooms?.filter(room => isWaiting(room) && room.occupied < room.capacity).length ?? 0;
  return <div className="hall-with-nav">
    <div key={tab} className={"hall-view " + slide.current}>{tab === "public" ? <PublicLobby rooms={rooms} refresh={refresh} /> : tab === "me" ? <MyPage publicRooms={rooms ?? []} /> : <GameHall publicRooms={rooms ?? []} />}</div>
    <nav className="hall-tabs" aria-label="大厅导航">
      <div className="hall-tabs-in" style={{ "--at": ORDER.indexOf(tab) } as React.CSSProperties}>
        <i className="hall-tabs-pill" aria-hidden="true" />
        {([["游戏", "/", "games"], ["房间大厅", "/?view=public", "public"], ["我的", "/?view=me", "me"]] as const).map(([label, url, key]) => {
          const active = key === tab;
          return <button key={url} type="button" data-testid={"tab-" + key} className={active ? "on" : ""} aria-current={active ? "page" : undefined} onClick={() => {
            haptic("tap");
            // 再点一次当前页签：回到最上面，和手机 app 一样
            if (active) { window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); if (key === "public") void refresh(); return; }
            history.pushState(null, "", url);
            window.scrollTo(0, 0); // 游戏页会在显示后回到自己上次的位置
            setTab(key);
          }}><i className="hall-tab-ico"><TabIcon tab={key} />{key === "public" && waiting > 0 && <span aria-label={waiting + " 个房间在等人"}>{waiting}</span>}</i>{label}</button>;
        })}
      </div>
    </nav>
  </div>;
}
