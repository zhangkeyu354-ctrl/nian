import React, { useEffect, useRef, useState } from "react";
import { GAMES } from "./GameHall.tsx";
import "./public-lobby.css";

type Room = { code: string; description: string; mode: "voice" | "text"; online: number; occupied: number; capacity: number; status: "LOBBY" | "IN_GAME"; game?: string };
const gameOf = (id?: string) => GAMES.find(g => g.id === (id === "cs" ? "crime-scene" : id));

/** 公开派对大厅：独立页面，只列公开房间，挑一个加入。 */
export function PublicLobby() {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [state, setState] = useState<"loading" | "ok" | "error">("loading");
  const [filter, setFilter] = useState<"all" | "voice" | "text" | "lobby">("all");
  const [updated, setUpdated] = useState(0);
  const busy = useRef(false);
  const load = async (quiet = false) => {
    if (busy.current) return; busy.current = true;
    if (!quiet) setState("loading");
    try { const r = await fetch("/api/party/public", { cache: "no-store" }); if (!r.ok) throw Error(); const body = await r.json() as { rooms: Room[] }; setRooms(body.rooms); setState("ok"); setUpdated(Date.now()); }
    catch { if (!quiet) setState("error"); }
    finally { busy.current = false; }
  };
  useEffect(() => {
    void load();
    // 只在页面可见时每 20 秒静默刷新一次，省流量
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(true); }, 20_000);
    const onVisible = () => { if (document.visibilityState === "visible") void load(true); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, []);
  const shown = rooms.filter(r => filter === "all" || (filter === "lobby" ? r.status === "LOBBY" : r.mode === filter));
  const counts = { all: rooms.length, lobby: rooms.filter(r => r.status === "LOBBY").length, voice: rooms.filter(r => r.mode === "voice").length, text: rooms.filter(r => r.mode === "text").length };
  return <div className="pl-page">
    <header className="pl-bar">
      <a className="pl-back" href="/" aria-label="返回大厅"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></a>
      <div className="pl-title"><h1>公开派对大厅</h1><small>{state === "ok" ? `${rooms.length} 个房间 · ${rooms.reduce((n, r) => n + r.online, 0)} 人在线` : "正在查找房间…"}</small></div>
      <button className="pl-refresh" onClick={() => void load()} disabled={state === "loading"} aria-label="刷新"><svg className={state === "loading" ? "spin" : ""} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg></button>
    </header>
    <nav className="pl-filters" aria-label="筛选">
      {([["all", "全部"], ["lobby", "正在选游戏"], ["voice", "语音房"], ["text", "文字房"]] as const).map(([k, label]) => <button key={k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{label}<span>{counts[k]}</span></button>)}
    </nav>
    <main className="pl-list">
      {state === "loading" && rooms.length === 0 && [0, 1, 2].map(i => <div key={i} className="pl-card pl-skeleton" />)}
      {state === "error" && <div className="pl-empty"><b>没能载入公开房间</b><span>检查一下网络，再试一次。</span><button onClick={() => void load()}>重新载入</button></div>}
      {state === "ok" && shown.length === 0 && <div className="pl-empty"><b>{rooms.length ? "这个分类下没有房间" : "现在还没有公开的派对"}</b><span>你可以开一个，在房间设置里勾选「在大厅公开」，就会出现在这里。</span><a href="/?party=new">开派对房</a></div>}
      {shown.map((room, i) => { const g = gameOf(room.game); const full = room.occupied >= room.capacity; const playing = room.status === "IN_GAME";
        return <article key={room.code} className={`pl-card${full ? " full" : ""}`} style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
          <div className="pl-cover" style={{ background: g?.bg ?? "#3a2d25" }}>{playing && g ? <img src={`/assets/hall/${g.id}-card.webp`} alt="" loading="lazy" decoding="async" /> : <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{room.mode === "voice" ? <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Zm-6 9a6 6 0 0 0 12 0M12 18v3m-3 0h6"/> : <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/>}</svg>}</div>
          <div className="pl-info">
            <div className="pl-top"><b className="pl-code">{room.code}</b><span className={`pl-tag ${room.mode}`}>{room.mode === "voice" ? "语音房" : "文字房"}</span></div>
            <p>{room.description || "一起选游戏，开一局吧"}</p>
            <div className="pl-meta"><span className={`pl-dot ${playing ? "busy" : "free"}`} />{playing ? `正在玩${g?.title ?? "游戏"}，可先进来等下一局` : "正在选游戏"}</div>
            <div className="pl-seats" aria-label={`${room.occupied}/${room.capacity} 席`}>{Array.from({ length: Math.min(room.capacity, 10) }, (_, k) => <i key={k} className={k < room.occupied ? "on" : ""} />)}<small>{room.online} 人在线 · {room.occupied}/{room.capacity}</small></div>
          </div>
          {full ? <span className="pl-join disabled">已满</span> : <a className="pl-join" href={`/?party=${room.code}`}>加入</a>}
        </article>; })}
    </main>
    {state === "ok" && rooms.length > 0 && <div className="pl-own"><a href="/?party=new">没有合适的？自己开一个</a></div>}
    {state === "ok" && <p className="pl-foot">{updated ? "每 20 秒自动刷新" : ""}</p>}
  </div>;
}
