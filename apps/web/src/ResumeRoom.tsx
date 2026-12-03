import React, { useEffect, useState } from "react";
import { GAMES } from "./GameHall.tsx";

type Match = { kind: "party" | "game"; game?: string; url: string };

export function ResumeRoom() {
  const [room, setRoom] = useState<(Match & { code: string }) | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    async function find() {
      const credentials = Object.keys(localStorage).reverse();
      for (const key of credentials) {
        const parsed = /^party:([A-Z0-9]{4})$/.exec(key) ?? /^([a-z]{2,3}|crime-scene)(?:-seat-|-token[-:]|:)([A-Z0-9]{4,8})$/.exec(key);
        if (!parsed || !localStorage.getItem(key)) continue;
        const party = parsed.length === 2;
        const code = party ? parsed[1] : parsed[2];
        const game = party ? undefined : parsed[1];
        if (game && game !== "dp" && !GAMES.some(item => item.id === game)) continue;
        const response = await fetch("/api/locate?code=" + encodeURIComponent(code), { signal: controller.signal });
        if (!response.ok && response.status !== 404) return;
        const { matches } = await response.json() as { matches: Match[] };
        if (controller.signal.aborted) return;
        const match = matches.find(item => party ? item.kind === "party" : item.kind === "game" && (item.game === game || game === "dp" && ["tp", "fa"].includes(item.game ?? "")));
        if (match) { setRoom({ ...match, code }); return; }
        localStorage.removeItem(key);
      }
    }
    void find().catch(() => {});
    return () => controller.abort();
  }, []);
  if (!room) return null;
  const label = room.kind === "party" ? "你的派对房" : (GAMES.find(game => game.id === room.game)?.title ?? "游戏") + "房间";
  return <div className="hall-resume"><a className="pl-join" href={room.url}>{label} {room.code} 还开着 · 回去</a></div>;
}
