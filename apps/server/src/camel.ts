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
import {
  play,
  settle,
  start,
  view,
  type Rules,
  type State,
} from "../../../packages/camel-up/index.ts";
export type Room = {
  party?: boolean;
  names: string[];
  tokens: string[];
  /** 开局选的版本和扩展；不写就是第二版 */
  rules?: Partial<Rules>;
  state?: State;
};
export const DEFAULT_RULES: Partial<Rules> = { edition: 2 };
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
          (m.rules?.edition === 1 || m.rules?.edition === 2)
        ) {
          r.rules = { edition: m.rules.edition };
          if (m.rules.edition === 1) for (const k of FLAGS) r.rules[k] = m.rules[k] === true;
        } else if (
          m.kind === "start" &&
          // 派对里房主会换人，谁在座都能开；自己开的桌由开桌的人开
          (r.party ? !r.state : i === 0 && (!r.state || r.state.done)) &&
          m.count === r.names.length
        ) {
          const rules = r.rules ?? DEFAULT_RULES;
          try {
            settle(rules, r.names.length);
          } catch (e) {
            return socket.emit("camel:notice", (e as Error).message);
          }
          r.state = start(r.names.length, m.first, randomInt, rules);
        } else if (
          m.kind === "play" &&
          r.state &&
          m.version === r.state.version
        ) {
          r.state = play(r.state, i, m.action, randomInt);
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
