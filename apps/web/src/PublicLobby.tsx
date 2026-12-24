import React, { useState } from "react";
import { GAMES } from "./GameHall.tsx";
import { assetRetryUrl } from "./asset-fallback.ts";
import "./public-lobby.css";

declare const __HALL_COVER_V__: Record<string, string>;

function PublicRoomCover({ id, title, eager }: { id: string; title: string; eager: boolean }) {
  const [stage, setStage] = useState(0);
  const versions = typeof __HALL_COVER_V__ === "object" ? __HALL_COVER_V__ : undefined;
  const key = `${id}-card`;
  const hasCover = !versions || !!versions[key];
  const src = `/assets/hall/${key}.webp${versions?.[key] ? `?v=${versions[key]}` : ""}`;
  if (!hasCover || stage >= 3) return <b style={{ fontSize: 12, padding: 4, textAlign: "center" }}>{title}</b>;
  const currentSrc = stage === 0 ? src : assetRetryUrl(src, stage) ?? `${src}${src.includes("?") ? "&" : "?"}retry=${stage}`;
  return (
    <img
      key={`${key}-${stage}`}
      className="hall-cover-img ready"
      src={currentSrc}
      alt=""
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onError={() => setStage((n) => n + 1)}
    />
  );
}

export type Room = { code: string; description: string; mode: "voice" | "text"; online: number; occupied: number; capacity: number; status: "LOBBY" | "IN_GAME"; game?: string; min?: number; /** 房主点了「公开招人」，指定要玩 game */ recruit?: boolean };
export const isWaiting = (room: Room) => room.status === "LOBBY" && room.min != null && room.online < room.min;
const order = (room: Room) => isWaiting(room) ? 0 : room.status === "LOBBY" ? 1 : 2;
const gameOf = (id?: string) => GAMES.find(g => g.id === (id === "cs" ? "crime-scene" : id));

/** 公开派对大厅：独立页面，只列公开房间，挑一个加入。 */
export function PublicLobby({ rooms: sharedRooms, refresh }: { rooms: Room[] | null; refresh: () => void }) {
  const rooms = sharedRooms ?? [];
  const state = sharedRooms ? "ok" : "loading";
  const [filter, setFilter] = useState<"all" | "voice" | "text" | "lobby" | "waiting">("all");
  const shown = rooms.filter(r => filter === "all" || (filter === "waiting" ? isWaiting(r) : filter === "lobby" ? r.status === "LOBBY" && !isWaiting(r) : r.mode === filter)).sort((a,b) => order(a) - order(b));
  const available = rooms.filter(r => r.status === "LOBBY" && r.occupied < r.capacity);
  const quick = available.find(r => isWaiting(r) && r.min === r.online + 1) ?? available.find(isWaiting) ?? available[0];
  const counts = { all: rooms.length, waiting: rooms.filter(isWaiting).length, lobby: rooms.filter(r => r.status === "LOBBY" && !isWaiting(r)).length, voice: rooms.filter(r => r.mode === "voice").length, text: rooms.filter(r => r.mode === "text").length };
  return <div className="pl-page">
    <header className="pl-bar">
      <div className="pl-title"><h1>公开房间大厅</h1><small>{state === "ok" ? `${rooms.length} 个房间 · ${rooms.reduce((n, r) => n + r.online, 0)} 人在线` : "正在查找房间…"}</small></div>
      <button className="pl-refresh" onClick={refresh}  aria-label="刷新"><svg className={state === "loading" ? "spin" : ""} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg></button>
    </header>
    <div className="pl-own"><a className="pl-quick" href={quick ? "/?party=" + quick.code + "&invite=1" : "/?party=new&choose=1&public=1"}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h3l10 10h3M4 17h3l10-10h3M17 4l3 3-3 3M17 14l3 3-3 3"/></svg><span><b>随便玩</b><small>{quick ? (isWaiting(quick) ? `直接进一个等人的房间 · 还缺 ${quick.min! - quick.online} 人` : "直接进一个正在选游戏的房间") : "现在没人等，帮你开一个公开房"}</small></span></a></div>
    <nav className="pl-filters" aria-label="筛选">
      {([["all", "全部"], ["waiting", "等人中"], ["lobby", "正在选游戏"], ["voice", "语音房"], ["text", "文字房"]] as const).map(([k, label]) => <button key={k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>{label}<span>{counts[k]}</span></button>)}
    </nav>
    <main className="pl-list">
      {state === "loading" && rooms.length === 0 && [0, 1, 2].map(i => <div key={i} className="pl-card pl-skeleton" />)}

      {state === "ok" && shown.length === 0 && <div className="pl-empty"><b>{rooms.length ? "这个分类下没有房间" : "现在还没有公开的房间"}</b><span>开一间公开房，就会出现在这里，别人能直接进来。也可以在游戏页点开想玩的游戏，再点「公开招人」。</span><a href="/?party=new&choose=1&public=1">开公开房</a></div>}
      {shown.map((room, i) => { const g = gameOf(room.game); const full = room.occupied >= room.capacity; const playing = room.status === "IN_GAME";
        return <article key={room.code} className={`pl-card${full ? " full" : ""}`} style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
          <div className="pl-cover" style={{ background: g?.bg ?? "#3a2d25" }}>{(playing || room.recruit) && g ? <PublicRoomCover id={g.id} title={g.title} eager={i < (typeof window !== "undefined" && window.innerWidth >= 960 ? 8 : 4)} /> : <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{room.mode === "voice" ? <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3Zm-6 9a6 6 0 0 0 12 0M12 18v3m-3 0h6"/> : <path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/>}</svg>}</div>
          <div className="pl-info">
            <div className="pl-top"><b className="pl-code">{room.code}</b><span className={`pl-tag ${room.mode}`}>{room.mode === "voice" ? "语音房" : "文字房"}</span></div>
            <p>{room.description || "一起选游戏，开一局吧"}</p>
            <div className="pl-meta"><span className={`pl-dot ${playing ? "busy" : "free"}`} />{playing ? `正在玩${g?.title ?? "游戏"}，可先进来等下一局` : room.recruit && g ? `想玩${g.title} · ${isWaiting(room) ? `还缺 ${room.min! - room.online} 人` : "人够了，还能进"}` : isWaiting(room) ? `等人中 · 还缺 ${room.min! - room.online} 人` : "正在选游戏"}</div>
            <div className="pl-seats" aria-label={`${room.occupied}/${room.capacity} 席`}>{Array.from({ length: Math.min(room.capacity, 10) }, (_, k) => <i key={k} className={k < room.occupied ? "on" : ""} />)}<small>{room.online} 人在线 · {room.occupied}/{room.capacity}</small></div>
          </div>
          {full ? <span className="pl-join disabled">已满</span> : <a className="pl-join" href={`/?party=${room.code}&invite=1`}>加入</a>}
        </article>; })}
    </main>
    {state === "ok" && rooms.length > 0 && <div className="pl-own"><a href="/?party=new&choose=1&public=1">没有合适的？自己开一个</a></div>}
    {state === "ok" && <p className="pl-foot">有新房间会自动出现</p>}
  </div>;
}
