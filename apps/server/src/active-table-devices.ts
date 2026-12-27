/** Separate live, non-persistent metric: a connected device counts once per active table.
 * The existing site/playing/daily/health metrics deliberately remain untouched.
 * Some game adapters do not expose socket-to-seat bindings; this is therefore a
 * table-level device count, NOT a claim about unique humans or verified seats.
 */
import type { TableState } from "./table-state.ts";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | undefined => v && typeof v === "object" ? v as Obj : undefined;
const str = (v: unknown): string | undefined => typeof v === "string" && v ? v : undefined;
const participantId = (v: unknown): string | undefined => str(v) ?? str(obj(v)?.id) ?? str(obj(v)?.playerId) ?? str(obj(v)?.seatId);

/** Return false only when room binding/roster proves the connection is not a seated participant.
 * No binding metadata (e.g. closure-only legacy adapters) means unknown, so the
 * device may be counted as a table connection, never called a confirmed seat.
 */
export function eligibleTableConnection(game: string, code: string, room: unknown, data: Obj): boolean {
  const r = obj(room);
  if (!r) return false;
  const file = obj(r.file) ?? r;
  const nested = obj(data[game]);
  const boundRoom = data[game === "dbd" ? "room" : game + "Room"];
  const tokenKey = game + "Token", playerKey = game + "PlayerId", seatKey = game === "dbd" ? "seatId" : game + "Seat";
  const hasBinding = Boolean(boundRoom) || Boolean(nested && "code" in nested);
  if (!hasBinding) return true; // Legacy adapter: room membership is the only available evidence.
  if (boundRoom && boundRoom !== room) return false;
  if (nested && "code" in nested && nested.code !== code) return false;
  const token = str(data[tokenKey]) ?? str(nested?.token);
  const id = str(data[playerKey]) ?? str(data[seatKey]) ?? str(nested?.id);
  if (!token && !id) return false; // Join-without-claim: known spectator.
  // DBD preset mode stores seats rather than players (each seat is independently claimed).
  const roster = game === "dbd" && file.mode === "preset" ? file.seats : file.players;
  let resolvedId = id;
  if (Array.isArray(roster)) {
    const p = roster.map(obj).find(p => p && !p.bot && (token ? p.token === token : participantId(p) === id));
    if (!p) return false; // Kicked/replaced or bot; do not trust cached socket ID.
    resolvedId = participantId(p) ?? id;
  }
  // A named member can still be an observer (e.g. unassigned Codenames player or Boss Fighters lobby member).
  const lineup = game === "bf" ? file.seats : file.lineup;
  if (Array.isArray(lineup) && resolvedId && lineup.length && !lineup.some(p => participantId(p) === resolvedId && !obj(p)?.bot)) return false;
  return true;
}

export function countActiveTableDevices(input: {
  game: string; state: TableState; room: unknown; lastActivity: number | undefined; now: number;
  members: Iterable<{ deviceId?: string; socketId: string; data: Obj; code: string }>;
}): number {
  const { game, state, room, lastActivity, now, members } = input;
  if (game === "party" || game === "voice" || state !== "play" || lastActivity === undefined || now - lastActivity >= 30 * 60_000) return 0;
  const r = obj(room), file = obj(r?.file) ?? r;
  if (!r || ["lobby", "draft", "waiting", "aborted", "over", "finished", "ended", "result"].includes(String(file?.stage ?? "").toLowerCase())) return 0;
  const devices = new Set<string>();
  for (const m of members) if (eligibleTableConnection(game, m.code, room, m.data)) devices.add(m.deviceId ? `device:${m.deviceId}` : `socket:${m.socketId}`);
  return devices.size;
}

/** Activity is scoped to the actual game's channel, not arbitrary party/voice/site traffic.
 * As with the previous activity clock, this records game requests, not a claim
 * that the rules engine accepted a move. Pure joins/reconnects/heartbeats are excluded.
 */
export function isTableActivityEvent(game: string | null, event: string, body: unknown): boolean {
  if (!game || game === "party" || game === "voice") return false;
  const payload = obj(body);
  if (game === "rose") return event === "rose" && !["create", "join", "chat", "ping", "resume"].includes(String(payload?.type ?? "")) && !!payload?.type;
  const [prefix, action] = event.split(":");
  if (!action || !(game === "dbd" ? prefix === "game" || prefix === "room" : prefix === game)) return false;
  return !/^(join|claim|create|ping|update|version|leave|chat|emote|emoted|resume|snapshot|reconnect|heartbeat)$/i.test(action);
}
