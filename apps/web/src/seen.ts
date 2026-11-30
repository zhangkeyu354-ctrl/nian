import { useEffect, useRef } from "react";
// 每台手机记住自己见过的题（只存题号，最多 1500 个），换房间也不会忘。
const CAP = 1500;
const key = (game: string) => "seen:" + game;
export function loadSeen(game: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key(game)) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
export function markSeen(game: string, ids: (string | null | undefined)[]) {
  const add = ids.filter((x): x is string => !!x);
  if (!add.length) return false;
  const cur = loadSeen(game);
  const set = new Set(cur);
  if (add.every((x) => set.has(x))) return false;
  const next = [...cur.filter((x) => !add.includes(x)), ...add].slice(-CAP);
  try {
    localStorage.setItem(key(game), JSON.stringify(next));
  } catch {}
  return true;
}
/**
 * 入座后把本机见过的题报给房间一次；之后每看到新题就记下来，并在大厅阶段再报一次，
 * 这样下一局开局时网站能避开在场所有人见过的题。
 */
export function useSeenSync(
  game: string,
  room: { code?: string; seated: boolean; inGame: boolean },
  ids: (string | null | undefined)[],
  send: (ids: string[]) => unknown,
) {
  const sentFor = useRef("");
  const dirty = useRef(false);
  const idKey = ids.filter(Boolean).join("|");
  useEffect(() => {
    if (markSeen(game, ids)) dirty.current = true;
  }, [game, idKey]);
  useEffect(() => {
    if (!room.seated || !room.code || room.inGame) return;
    const tag = room.code;
    if (sentFor.current === tag && !dirty.current) return;
    sentFor.current = tag;
    dirty.current = false;
    send(loadSeen(game));
  }, [game, room.code, room.seated, room.inGame]);
}
