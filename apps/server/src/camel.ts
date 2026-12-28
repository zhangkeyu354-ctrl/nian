import type { Server } from "socket.io";
import { randomInt, randomUUID } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  existsSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
  play,
  start,
  view,
  type State,
} from "../../../packages/camel-up/index.ts";
export type Room = {
  party?: boolean;
  names: string[];
  tokens: string[];
  state?: State;
};
export function attachCamel(io: Server, dir: string) {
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
    for (const sid of ns.adapter.rooms.get("camel:" + id) ?? []) {
      const peer = ns.sockets.get(sid);
      if (!peer) continue;
      const me = peer.data.camelSeat;
      peer.emit("camel:table", {
        code: id,
        me,
        token: r.tokens[me],
        names: r.names,
        state: r.state && view(r.state, me),
      });
    }
  }
  mkdirSync(dir, { recursive: true });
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
        const path = join(dir, id + ".json");
        if (create === existsSync(path))
          return socket.emit("camel:notice", "请核对房间号后重试");
        const r: Room = create
          ? { names: [], tokens: [] }
          : JSON.parse(readFileSync(path, "utf8"));
        let i = seat;
        if (enter) {
          i = r.tokens.indexOf(m.token);
          if (i < 0) {
            if (r.party || r.state || r.names.length >= 8)
              return socket.emit(
                "camel:notice",
                "房间已开局或已满，原玩家请用原浏览器返回",
              );
            if (typeof m.name !== "string" || !m.name.trim()) throw Error();
            i = r.names.length;
            r.names.push(m.name.trim().slice(0, 12));
            r.tokens.push(randomUUID());
          }
        } else if (
          m.kind === "start" &&
          i === 0 &&
          !r.state &&
          m.count === r.names.length
        ) {
          r.state = start(r.names.length, m.first, randomInt);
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
        socket.emit("camel:notice", "操作未生效，请检查人数或刷新重试");
      }
    });
  });
  return { rooms, get, save, broadcast };
}
