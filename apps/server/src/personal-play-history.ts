import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { TableState } from "./table-state.ts";

const IDLE = 10 * 60_000;
const KEEP = 48 * 3600_000;
const EMIT = 10_000;
type Status = "active" | "finished" | "interrupted";
type Identity = { id: string; marker: string; startedAt: number; touchedAt: number; state: TableState };
type Participant = { ms: number; last: number; sent: number; status: Status };
export interface HistoryPacket {
  id: string; epoch: string; game: string; startedAt: number; at: number; ms: number; status: Status;
}
export interface HistoryTable {
  name: string; game: string; marker: string; state: TableState;
  members: Set<string>; lastActivity?: number;
}
type Obj = Record<string, unknown>;
const obj = (value: unknown): Obj => value && typeof value === "object" ? value as Obj : {};
/** Room creation and match identity are not player data. The fallback registry
 * handles legacy engines without a per-match counter, including server restart. */
export function historyMarker(room: unknown): string {
  const r = obj(room), f = obj(r.file ?? r);
  const game = obj(f.game), options = obj(f.options), draft = obj(f.draft);
  return JSON.stringify([f.createdAt ?? f.created ?? null,
    f.match ?? f.matchId ?? game.id ?? f.startedAt ?? f.start ?? options.seed ?? draft.seed ?? null]);
}
export function historyTableState(state: TableState, room: unknown): TableState {
  const r = obj(room), f = obj(r.file ?? r);
  return /^(lobby|waiting|draft|aborted)$/i.test(String(f.stage ?? "")) ? "wait" : state;
}

/** Only current round identity is persisted; individual histories remain in
 * browsers. The short-lived participant map is never serialized or exposed
 * through an HTTP endpoint. Every packet is cumulative within this boot epoch. */
export function createPersonalPlayHistory(emit: (device: string, packet: HistoryPacket) => void, file?: string) {
  const epoch = randomUUID(), identities = new Map<string, Identity>();
  const rounds = new Map<string, { id: string; game: string; people: Map<string, Participant> }>();
  let dirty = false;
  if (file) try {
    const saved = JSON.parse(readFileSync(file, "utf8")) as Array<[string, Identity]>;
    for (const [name, value] of saved) if (value && typeof value.id === "string"
      && value.touchedAt >= Date.now() - KEEP) identities.set(name, value);
  } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") console.warn("读取对局识别记录失败", String(error)); }
  function save() {
    if (!file || !dirty) return;
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file + ".tmp", JSON.stringify([...identities]), { mode: 0o600 });
      renameSync(file + ".tmp", file); dirty = false;
    } catch (error) { console.warn("保存对局识别记录失败", String(error)); }
  }
  function send(device: string, identity: Identity, game: string, person: Participant, now: number) {
    person.sent = now;
    emit(device, { id: identity.id, epoch, game, startedAt: identity.startedAt, at: now, ms: person.ms, status: person.status });
  }
  function finish(name: string, identity: Identity, status: Status, now: number) {
    const round = rounds.get(name);
    if (round?.id === identity.id) {
      for (const [device, person] of round.people) {
        if (person.status !== "active") continue;
        person.status = status;
        send(device, identity, round.game, person, now);
      }
      rounds.delete(name);
    }
  }
  function sample(tables: HistoryTable[], now = Date.now()) {
    const seen = new Set<string>();
    for (const table of tables) {
      seen.add(table.name);
      let identity = identities.get(table.name);
      if (identity && identity.marker !== table.marker) {
        finish(table.name, identity, "interrupted", now);
        identities.delete(table.name); identity = undefined; dirty = true;
      }
      if (table.state !== "play") {
        if (identity?.state === "play") {
          finish(table.name, identity, table.state === "over" ? "finished" : "interrupted", now);
          identity.state = table.state; identity.touchedAt = now; dirty = true;
        }
        continue;
      }
      if (!identity || identity.state !== "play") {
        identity = { id: randomUUID(), marker: table.marker, startedAt: now, touchedAt: now, state: "play" };
        identities.set(table.name, identity); dirty = true;
      } else if (now - identity.touchedAt > 60_000) { identity.touchedAt = now; dirty = true; }
      let round = rounds.get(table.name);
      if (!round || round.id !== identity.id) {
        round = { id: identity.id, game: table.game, people: new Map() };
        rounds.set(table.name, round);
      }
      const awake = now - (table.lastActivity ?? identity.startedAt) <= IDLE;
      for (const [device, person] of round.people) {
        if (!table.members.has(device) && person.status === "active") {
          person.status = "interrupted"; send(device, identity, round.game, person, now);
        }
      }
      for (const device of table.members) {
        let person = round.people.get(device);
        if (!person) {
          person = { ms: 0, last: now, sent: 0, status: "active" };
          round.people.set(device, person);
          send(device, identity, round.game, person, now);
        } else {
          const wasActive = person.status === "active", elapsed = now - person.last;
          // No credit for disconnects, idle tables, or a suspended process.
          if (awake && wasActive && elapsed > 0 && elapsed <= 5_000) person.ms += elapsed;
          person.last = now; person.status = "active";
          if (!wasActive || now - person.sent >= EMIT) send(device, identity, round.game, person, now);
        }
      }
    }
    // The caller samples previously observed rooms too, including empty ones.
    // If a room was removed, close the old round without fabricating a result.
    for (const [name, identity] of identities) {
      if (!seen.has(name) && identity.state === "play") {
        finish(name, identity, "interrupted", now);
        identity.state = "wait"; identity.touchedAt = now; dirty = true;
      }
      if (now - identity.touchedAt > KEEP) {
        identities.delete(name); rounds.delete(name); dirty = true;
      }
    }
    save();
  }
  return { sample, save, trackedRooms: () => [...identities].filter(([, v]) => v.state === "play").map(([name]) => name) };
}
