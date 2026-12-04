import React, { useCallback, useEffect, useRef, useState } from "react";
import { GameHall } from "./GameHall.tsx";
import { PublicLobby, isWaiting, type Room } from "./PublicLobby.tsx";
import { Icon } from "./PartyShell.tsx";

const isPublic = () => new URLSearchParams(location.search).get("view") === "public";

export function HallNav() {
  const [publicTab, setPublicTab] = useState(isPublic);
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const fetching = useRef(false);
  const refresh = useCallback(async () => {
    if (document.hidden || fetching.current) return;
    fetching.current = true;
    try {
      const response = await fetch("/api/party/public", { cache: "no-store" });
      if (response.ok) setRooms((await response.json()).rooms);
    } catch {
      setRooms(current => current ?? []);
    } finally {
      fetching.current = false;
    }
  }, []);
  useEffect(() => {
    const pop = () => setPublicTab(isPublic());
    addEventListener("popstate", pop);
    document.addEventListener("visibilitychange", refresh);
    void refresh();
    const timer = setInterval(refresh, 30_000);
    return () => {
      removeEventListener("popstate", pop);
      document.removeEventListener("visibilitychange", refresh);
      clearInterval(timer);
    };
  }, [refresh]);
  const waiting = rooms?.filter(room => isWaiting(room) && room.occupied < room.capacity).length ?? 0;
  return <div className="hall-with-nav">
    {publicTab ? <PublicLobby rooms={rooms} refresh={refresh} /> : <GameHall publicRooms={rooms ?? []} />}
    <nav className="hall-tabs" aria-label="大厅导航">
      {([["游戏", "/", "grid"], ["派对大厅", "/?view=public", "users"]] as const).map(([label, url, icon], index) => {
        const active = Boolean(index) === publicTab;
        return <button key={url} type="button" className={active ? "on" : ""} aria-current={active ? "page" : undefined} onClick={() => {
          if (active) return;
          history.pushState(null, "", url);
          setPublicTab(Boolean(index));
          window.scrollTo(0, 0);
        }}><i className="hall-tab-ico"><Icon name={icon} />{index === 1 && waiting > 0 && <span aria-label={waiting + " 个房间在等人"}>{waiting}</span>}</i>{label}</button>;
      })}
    </nav>
  </div>;
}
