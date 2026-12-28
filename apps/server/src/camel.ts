import type { Server } from "socket.io";
import { randomInt, randomUUID } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  existsSync,
  renameSync,
  writeFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { join } from "node:path";
import * as board from "../../../packages/camel-up/index.ts";
import * as cards from "../../../packages/camel-up/cards.ts";
import * as off from "../../../packages/camel-up/offseason.ts";
type Rules = Partial<board.Rules> | cards.Rules | off.Rules;
type State = board.State | cards.State | off.State;
export type Room = {
  party?: boolean;
  names: string[];
  tokens: string[];
  /** 开局选的版本和扩展；不写就是第二版 */
  rules?: Rules;
  state?: State;
};
export const DEFAULT_RULES: Rules = { edition: 2 };
const isCards = (r: Rules): r is cards.Rules => r.edition === 2016 || r.edition === 2023;
const isOff = (r: Rules): r is off.Rules => r.edition === 2021;
const cardState = (s: State): s is cards.State => isCards(s.rules);
const offState = (s: State): s is off.State => isOff(s.rules);
const view = (s: State, i: number) =>
  offState(s) ? off.view(s, i) : cardState(s) ? cards.view(s, i) : board.view(s, i);
/** 只收认识的版本和扩展，其余字段丢掉 */
function clean(m: Record<string, unknown> | undefined): Rules | null {
  if (m?.edition === 2021) return { edition: 2021, anyswap: m.anyswap === true };
  if (m?.edition === 2 || m?.edition === 2023)
    return { edition: m.edition };
  if (m?.edition === 2016) return { edition: 2016, trophies: m.trophies === true };
  if (m?.edition !== 1) return null;
  const r: Partial<board.Rules> = { edition: 1 };
  for (const k of FLAGS) r[k] = m[k] === true;
  return r;
}
const FLAGS = ["long", "spicy", "camera", "spots", "pals", "referee", "whirl"] as const;
export function attachCamel(
  io: Server,
  dir: string,
  { maxRooms = 200, idleMs = 86_400_000 } = {},
) {
  const ns = io.sockets;
  const rooms = new Map<string, Room>();
  const file = (id: string) => join(dir, id + ".json");
  const get = (id: string): Room | undefined => {
    if (!/^\d{6}$/.test(id)) return;
    return (
      rooms.get(id) ??
      (existsSync(file(id))
        ? JSON.parse(readFileSync(file(id), "utf8"))
        : undefined)
    );
  };
  function save(id: string, r: Room) {
    const path = file(id);
    writeFileSync(path + ".tmp", JSON.stringify(r));
    renameSync(path + ".tmp", path);
    rooms.set(id, r);
  }
  function broadcast(id: string, r: Room) {
    const online = r.names.map(() => false);
    for (const sid of ns.adapter.rooms.get("camel:" + id) ?? []) {
      const at = ns.sockets.get(sid)?.data.camelSeat;
      if (at !== undefined) online[at] = true;
    }
    for (const sid of ns.adapter.rooms.get("camel:" + id) ?? []) {
      const peer = ns.sockets.get(sid);
      if (!peer) continue;
      const me = peer.data.camelSeat;
      peer.emit("camel:table", {
        code: id,
        me,
        token: r.tokens[me],
        names: r.names,
        online,
        party: !!r.party,
        rules: r.rules ?? DEFAULT_RULES,
        state: r.state && view(r.state, me),
      });
    }
  }
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) {
    const id = name.replace(/\.json$/, "");
    const r = get(id);
    if (r) rooms.set(id, r);
  }
  // 没人连着、又太久没动过的房间删掉
  setInterval(() => {
    for (const id of rooms.keys()) {
      if (ns.adapter.rooms.get("camel:" + id)?.size) continue;
      if (existsSync(file(id)) && Date.now() - statSync(file(id)).mtimeMs < idleMs)
        continue;
      rooms.delete(id);
      rmSync(file(id), { force: true });
    }
  }, 600_000).unref();
  ns.on("connection", (socket) => {
    let code = "",
      seat = -1;
    socket.on("camel:command", (m) => {
      try {
        if (!m || typeof m !== "object") throw Error();
        const enter = m.kind === "enter";
        if (enter && code) throw Error();
        const create = enter && m.code === "";
        const id = enter
          ? create
            ? String(randomInt(100000, 1000000))
            : m.code
          : code;
        if (typeof id !== "string" || !/^\d{6}$/.test(id)) throw Error();
        const old = get(id);
        if (create && rooms.size >= maxRooms)
          return socket.emit("camel:notice", "房间开满了，过一会儿再来");
        if (create === !!old)
          return socket.emit("camel:notice", "没找到这个房间，核对一下房号");
        const r: Room = old ? structuredClone(old) : { names: [], tokens: [] };
        let i = seat;
        if (enter) {
          i = r.tokens.indexOf(m.token);
          if (i < 0) {
            if (r.party || r.state || r.names.length >= 10)
              return socket.emit(
                "camel:notice",
                "这桌已经开赛或坐满了。原来的玩家请用原来的浏览器回来",
              );
            if (typeof m.name !== "string" || !m.name.trim()) throw Error();
            i = r.names.length;
            r.names.push(m.name.trim().slice(0, 12));
            r.tokens.push(randomUUID());
          }
        } else if (
          m.kind === "rules" &&
          (r.party || i === 0) &&
          (!r.state || r.state.done) &&
          clean(m.rules)
        ) {
          r.rules = clean(m.rules)!;
          // 上一局打完了换版本，就回到候场
          if (!r.party) delete r.state;
        } else if (
          m.kind === "start" &&
          // 派对里房主会换人，谁在座都能开；自己开的桌由开桌的人开
          (r.party ? !r.state : i === 0 && (!r.state || r.state.done)) &&
          m.count === r.names.length
        ) {
          const rules = r.rules ?? DEFAULT_RULES;
          try {
            if (isOff(rules)) off.settle(rules, r.names.length);
            else if (isCards(rules)) cards.settle(rules, r.names.length);
            else board.settle(rules, r.names.length);
          } catch (e) {
            return socket.emit("camel:notice", (e as Error).message);
          }
          r.state = isOff(rules)
            ? off.start(r.names.length, m.first, randomInt, rules)
            : isCards(rules)
            ? cards.start(r.names.length, m.first, randomInt, rules)
            : board.start(r.names.length, m.first, randomInt, rules);
        } else if (
          m.kind === "play" &&
          r.state &&
          // 分牌、出价时大家同时挑，别人先挑完不算过期；只看自己是不是还在这一步
          (m.version === r.state.version ||
            (offState(r.state) &&
              m.step &&
              String(m.action).startsWith("bid:") &&
              off.bidKey(r.state) === m.step) ||
            (cardState(r.state) && m.step && cards.pick(r.state, i)?.step === m.step))
        ) {
          r.state = offState(r.state)
            ? off.play(r.state, i, String(m.action), randomInt)
            : cardState(r.state)
            ? cards.play(r.state, i, String(m.action), randomInt)
            : board.play(r.state, i, String(m.action), randomInt);
        } else throw Error();
        save(id, r);
        code = id;
        seat = i;
        socket.data.camelSeat = i;
        socket.join("camel:" + id);
        broadcast(id, r);
      } catch {
        socket.emit("camel:notice", "这一步没成，局面可能刚变过，再试一次");
      }
    });
    socket.on("disconnect", () => {
      const r = code && rooms.get(code);
      if (r) broadcast(code, r);
    });
  });
  return { rooms, get, save, broadcast };
}
