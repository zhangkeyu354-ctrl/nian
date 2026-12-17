import React, { useEffect, useState } from "react";
import { GAMES } from "./GameHall.tsx";

type Match = { kind: "party" | "game"; game?: string; url: string };

export function ResumeRoom() {
  const [room, setRoom] = useState<(Match & { code: string; key: string }) | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function find() {
      const credentials = Object.keys(localStorage).reverse();
      for (const key of credentials) {
        const parsed = /^party:([A-Z0-9]{4})$/.exec(key) ?? /^([a-z]{2,3}|crime-scene|scout)(?:-seat-|-token[-:]|:)([A-Z0-9]{4,8})$/.exec(key);
        if (!parsed || !localStorage.getItem(key) || localStorage.getItem("hall:hide-resume:" + key)) continue;
        const party = parsed.length === 2;
        const code = party ? parsed[1] : parsed[2];
        const game = party ? undefined : parsed[1];
        if (game && game !== "dp" && !GAMES.some(item => item.id === game)) continue;
        let token = "";
        try {
          const raw = localStorage.getItem(key) ?? "";
          const parsedVal = JSON.parse(raw);
          token = typeof parsedVal === "string" ? parsedVal : (parsedVal?.token ?? "");
        } catch {
          token = localStorage.getItem(key) ?? "";
        }
        const q = new URLSearchParams({ code });
        if (token) q.set("token", token);
        const response = await fetch("/api/locate?" + q.toString(), { signal: controller.signal });
        if (!response.ok && response.status !== 404) return;
        const { matches } = await response.json() as { matches: Match[] };
        if (controller.signal.aborted) return;
        const match = matches.find(item => party ? item.kind === "party" : item.kind === "game" && (item.game === game || game === "dp" && ["tp", "fa"].includes(item.game ?? "")));
        if (match) { setRoom({ ...match, code, key }); return; }
        localStorage.removeItem(key);
      }
    }
    void find().catch(() => {});
    return () => controller.abort();
  }, []);
  if (!room) return null;
  const label = room.kind === "party" ? "你的派对房" : (GAMES.find(game => game.id === room.game)?.title ?? "游戏") + "房间";
  return <div className="hall-resume">
    <a className="hall-resume-link" href={room.url}><i aria-hidden="true" /><span><b>{label} {room.code} 还开着</b><small>{room.kind === "party" ? "朋友们可能还在里面" : "回去接着玩"}</small></span><em>回去</em></a>
    <button type="button" className="hall-resume-dismiss" aria-label="隐藏回房提示" title="隐藏回房提示" onClick={() => {
      try { localStorage.setItem("hall:hide-resume:" + room.key, "1"); } catch { /* current page can still dismiss */ }
      setRoom(null);
    }}>×</button>
  </div>;
}
