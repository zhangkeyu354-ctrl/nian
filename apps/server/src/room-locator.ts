export interface RoomMatch { kind: "party" | "game"; game?: string; url: string }

/** 房号只用于定位，入座仍由对应房间的凭证和人数校验决定。 */
export function locateRoom(code: string, sources: { party: (code: string) => boolean; games: ReadonlyArray<[string, (code: string) => boolean]> }) {
  const normalized = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{4,8}$/.test(normalized)) return { code: normalized, matches: [] as RoomMatch[] };
  const matches: RoomMatch[] = [];
  if (sources.party(normalized)) matches.push({ kind: "party", url: `/?party=${normalized}` });
  for (const [game, exists] of sources.games) if (exists(normalized)) {
    const query = game === "dbd" ? `room=${normalized}` : `game=${encodeURIComponent(game)}&room=${normalized}`;
    matches.push({ kind: "game", game, url: `/?${query}` });
  }
  return { code: normalized, matches, ...(matches.length === 1 ? matches[0] : {}) };
}
