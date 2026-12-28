/** Separate live, non-persistent metric: a connected device counts once per active table.
 * The existing site/playing/daily/health metrics deliberately remain untouched.
 * Some game adapters do not expose socket-to-seat bindings; this is therefore a
 * table-level device count, NOT a claim about unique humans or verified seats.
 */
import type { TableState } from "./table-state.ts";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | undefined => v && typeof v === "object" ? v as Obj : undefined;
const str = (v: unknown): string | undefined => typeof v === "string" && v ? v : undefined;
const LINEUP_IDS = new Set(["cb", "lc", "gm", "nm", "kb", "rr", "un", "lt", "sd", "wm", "ta", "cn"]);
const participantId = (v: unknown): string | undefined => str(v) ?? str(obj(v)?.id) ?? str(obj(v)?.playerId) ?? str(obj(v)?.seatId) ?? str(obj(v)?.playerKey);

/** Return false only when room binding/roster proves the connection is not a seated participant.
 * No binding metadata (e.g. closure-only legacy adapters) means unknown, so the
 * device may be counted as a table connection, never called a confirmed seat.
 */
export function eligibleTableConnection(game: string, code: string, room: unknown, data: Obj, checkLineup = true): boolean {
  const r = obj(room);
  if (!r) return false;
  const file = obj(r.file) ?? r;
  const nested = obj(data[game]);
  const boundRoom = data[game === "dbd" ? "room" : game + "Room"];
  const tokenKey = game + "Token", playerKey = game + "PlayerId", seatKey = game === "dbd" ? "seatId" : game + "Seat";
  const hasBinding = Boolean(boundRoom) || Boolean(nested && "code" in nested);
  if (!hasBinding) return true; // Legacy adapter: room membership is the only available evidence.
  // A few adapters use a room code rather than a room reference. Only reject
  // when the binding's code is known and definitely identifies another table.
  const bindingCode = str(boundRoom) ?? str(obj(boundRoom)?.code) ?? str(obj(obj(boundRoom)?.file)?.code);
  if (boundRoom && boundRoom !== room && bindingCode && bindingCode !== code) return false;
  if (nested && "code" in nested && nested.code !== code) return false;
  const token = str(data[tokenKey]) ?? str(nested?.token);
  const id = str(data[playerKey]) ?? str(data[seatKey]) ?? str(nested?.id);
  if (!token && !id) return false; // Join-without-claim: known spectator.
  // PrivateTable (炸弹猫) hides its roster behind its own authoritative seat method.
  if (game === "ek" && typeof r.seat === "function") {
    if (!token) return false;
    return (r.seat as (credential: string) => number).call(room, token) >= 0;
  }
  // DBD preset mode stores seats rather than players (each seat is independently claimed).
  const roster = game === "dbd" && file.mode === "preset" ? file.seats : file.players;
  let resolvedId = id;
  if (Array.isArray(roster) && roster.length) {
    if (roster.some(p => !!obj(p)?.bot && ((token && obj(p)?.token === token) || (id && participantId(p) === id)))) return false;
    const humans = roster.filter(p => !obj(p)?.bot);
    // Do not assume an array in a legacy adapter is the same credential format.
    // A complete comparable roster may disprove a seat; an opaque/incomplete
    // roster can only leave the connection unverified (device×table estimate).
    const tokenComparable = !!token && humans.length > 0 && humans.every(p => !!str(obj(p)?.token));
    const idComparable = !!id && roster.every(p => !!obj(p) && participantId(p) !== undefined);
    const byToken = token ? humans.find(p => obj(p)?.token === token) : undefined;
    const byId = id ? humans.find(p => participantId(p) === id) : undefined;
    if (tokenComparable && byToken === undefined) return false;
    if (!tokenComparable && idComparable && byId === undefined && byToken === undefined) return false;
    resolvedId = participantId(byToken ?? byId) ?? id;
  }
  // A named member can still be an observer (e.g. unassigned Codenames player or Boss Fighters lobby member).
  const lineup = game === "bf" ? file.seats : LINEUP_IDS.has(game) ? file.lineup : undefined;
  if (checkLineup && Array.isArray(lineup) && resolvedId && lineup.length && lineup.every(p => participantId(p) !== undefined) && !lineup.some(p => participantId(p) === resolvedId && !obj(p)?.bot)) return false;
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
  if (game === "ds") return event === "act";
  if (game === "camel") return event === "camel:command" && ["start", "play"].includes(String(payload?.kind));
  if (game === "clever") return event === "command" && ["start", "play", "next", "reroll", "return"].includes(String(payload?.op));
  if (game === "rose") return event === "rose" && !["create", "join", "chat", "ping", "resume"].includes(String(payload?.type ?? "")) && !!payload?.type;
  const [prefix, action] = event.split(":");
  if (!action || !(game === "dbd" ? prefix === "game" || prefix === "room" : prefix === game)) return false;
  if (/^(join|claim|create|enter|list|ping|pong|update|version|leave|left|chat|emote|emoted|emote-show|resume|snapshot|reconnect|heartbeat|view|drawings|page|replay|quote|ack|say|fun)$/i.test(action)) return false;
  // Some games use action/command messages even for pure navigation or chat.
  const type = obj(payload?.action)?.type ?? obj(payload?.command)?.type ?? payload?.type;
  return !/^(chat|leave|ping|heartbeat|reconnect|resume)$/i.test(String(type ?? ""));
}
