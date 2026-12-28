export type MatchStatus = "active" | "finished" | "interrupted";
export type MatchRecord = { id: string; game: string; startedAt: number; at: number; ms: number; status: MatchStatus; imported?: boolean };
const PREFIX = "hall:history:v1:";
const gamesAlias = (game: string) => game === "cs" ? "crime-scene" : game;
export function readMatchHistory(storage?: Storage, now = Date.now()): MatchRecord[] {
  const matches = new Map<string, MatchRecord>();
  try {
    storage ??= localStorage;
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      try {
        const p = JSON.parse(storage.getItem(key) ?? "null");
        if (!p || typeof p.id !== "string" || typeof p.game !== "string" ||
          !Number.isFinite(p.startedAt) || !Number.isFinite(p.at) || !Number.isFinite(p.ms) ||
          p.ms < 0 || p.startedAt <= 0 || p.startedAt > 8.64e15 || p.at > 8.64e15 || !["active","finished","interrupted"].includes(p.status)) continue;
        const old = matches.get(p.id);
        const incoming: MatchRecord = { id: p.id, game: gamesAlias(p.game), startedAt: p.startedAt,
          at: p.at, ms: p.ms, status: p.status };
        if (old) {
          old.ms += incoming.ms;
          old.startedAt = Math.min(old.startedAt, incoming.startedAt);
          if (incoming.status === "finished" || (old.status !== "finished" && incoming.at >= old.at)) old.status = incoming.status;
          old.at = Math.max(old.at, incoming.at);
        } else matches.set(p.id, incoming);
      } catch { /* A malformed entry cannot hide other games. */ }
    }
  } catch { /* no local storage */ }
  return [...matches.values()].map(m => m.status === "active" && now - m.at > 30_000
    ? { ...m, status: "interrupted" as const } : m).sort((a,b) => b.startedAt - a.startedAt || b.at - a.at);
}
export function summarizeMatches(records: MatchRecord[]) {
  const games = new Map<string, {game: string; ms: number; played: number; completed: number}>();
  let ms = 0, completed = 0;
  for (const r of records) {
    const g = games.get(r.game) ?? { game: r.game, ms: 0, played: 0, completed: 0 };
    g.ms += r.ms; g.played++; ms += r.ms;
    if (r.status === "finished") { g.completed++; completed++; }
    games.set(r.game, g);
  }
  return { ms, completed, games: [...games.values()].sort((a,b) => b.ms - a.ms || b.played - a.played) };
}
export function formatPlayTime(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min === 0) return Math.floor(ms / 1000) + " 秒";
  const hours = Math.floor(min / 60);
  return hours ? hours + " 小时" + (min % 60 ? " " + min % 60 + " 分钟" : "") : min + " 分钟";
}
/** This static module is also used by Clever's independent page. Avoid bundling
 * another copy of the storage writer; it is served from the same origin. */
export function receiveHistoryPacket(packet: unknown) {
  const url = "/personal-play-history.js"; void import(/* @vite-ignore */ url).then(m => m.saveHistoryPacket(packet)).catch(() => {});
}

/** Authenticated account history arrives from our server, not localStorage. */
export function readAccountMatches(values:unknown[],now=Date.now()):MatchRecord[]{
 const m=new Map<string,MatchRecord>();for(const v of values){if(!v||typeof v!=="object")continue;const p=v as MatchRecord&{verified:number};if(typeof p.id!=="string"||typeof p.game!=="string"||!Number.isFinite(p.startedAt)||!Number.isFinite(p.at)||!Number.isFinite(p.ms))continue;const old=m.get(p.id);if(old){old.ms+=p.ms;old.startedAt=Math.min(old.startedAt,p.startedAt);if(p.status==="finished"||(old.status!=="finished"&&p.at>=old.at))old.status=p.status;old.at=Math.max(old.at,p.at);old.imported=old.imported||p.verified===0;}else m.set(p.id,{id:p.id,game:gamesAlias(p.game),startedAt:p.startedAt,at:p.at,ms:p.ms,status:p.status,imported:p.verified===0});}return [...m.values()].map(x=>x.status==="active"&&now-x.at>30_000?{...x,status:"interrupted" as const}:x).sort((a,b)=>b.startedAt-a.startedAt||b.at-a.at);
}
