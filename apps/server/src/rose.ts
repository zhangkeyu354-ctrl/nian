import { roseParty } from "./party-adapters/rose.ts";
import { randomInt, randomUUID } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
  existsSync,
  statSync,
} from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import {
  deal,
  move,
  view,
  choices,
  blood,
  type State,
} from "../../../packages/rose/game.ts";
import { cutName } from "./name.ts";
export type Room = {
  party?: boolean;
  host?: number;
  code: string;
  players: { name: string; token: string; bot: boolean }[];
  state?: State;
  batch?: number;
  v: number;
  chat: string[];
};
export function attachRose(io: Server, dir: string, max: number) {
  mkdirSync(dir, { recursive: true });
  const rooms = new Map<string, Room>(),
    active = new Map<Socket, { r: Room; i: number }>(),
    timers = new Map<Room, NodeJS.Timeout>();
  const file = (code: string) => join(dir, code + ".json");
  const save = (r: Room) => {
    let path = file(r.code);
    writeFileSync(path + ".tmp", JSON.stringify(r));
    renameSync(path + ".tmp", path);
  };
  function fresh() {
    let code: string;
    do {
      code = Array.from(
        { length: 4 },
        () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
      ).join("");
    } while (existsSync(file(code)));
    return code;
  }
  function load(code: string) {
    if (!/^[A-Z2-9]{4}$/.test(code)) return;
    let r = rooms.get(code);
    if (
      !r &&
      existsSync(file(code)) &&
      Date.now() - statSync(file(code)).mtimeMs < 86400000
    )
      r = JSON.parse(readFileSync(file(code), "utf8"));
    return r;
  }
  // If the host is absent, let the first connected player request a single
  // automatic move. Ownership, restart rights and private views stay unchanged.
  function assistantSeat(r: Room) {
    const present = [...active.values()]
      .filter((a) => a.r === r)
      .map((a) => a.i);
    const host = r.host ?? 0;
    return present.includes(host) ? host : Math.min(...present);
  }
  function publish(r: Room) {
    const online = new Set(
      [...active.values()].filter((a) => a.r === r).map((a) => a.i),
    );
    const people = r.players.map(({ name, bot }, i) => ({
      name,
      bot,
      connected: bot || online.has(i),
    }));
    for (const [socket, a] of active)
      if (a.r === r)
        socket.emit("rose:view", {
          people,
          code: r.code,
          host: r.host ?? 0,
          assistant: assistantSeat(r),
          me: a.i,
          v: r.v,
          chat: r.chat,
          game: r.state ? view(r.state, a.i) : null,
        });
    if (!online.size) {
      clearTimeout(timers.get(r));
      timers.delete(r);
      rooms.delete(r.code);
      return;
    }
    const s = r.state;
    if (!s || timers.has(r)) return;
    const i = r.players.findIndex((p, i) => p.bot && choices(s, i).length);
    if (i < 0) return;
    timers.set(
      r,
      setTimeout(
        () => {
          timers.delete(r);
          if (r.state === s) {
            const options = choices(s, i),
              p = s.players[i];
            let x = options[randomInt(options.length)];
            if (s.phase === "暗出") {
              const preferred = options.filter(
                (k) =>
                  k >= 0 &&
                  (blood(p.role) ? blood(p.hand[k]) : p.hand[k] !== 6),
              );
              if (preferred.length && randomInt(4) !== 0)
                x = preferred[randomInt(preferred.length)];
            }
            r.state = move(s, i, x, randomInt);
            r.v++;
            if (s.phase !== r.state.phase) r.batch = r.v;
            save(r);
          }
          publish(r);
        },
        ["夜幕", "揭幕"].includes(s.phase) ? 100 : 810,
      ),
    );
  }
  io.on("connection", (socket) => {
    function leave() {
      const a = active.get(socket);
      active.delete(socket);
      if (a) publish(a.r);
    }
    socket.on("disconnect", leave);
    socket.on("rose", (q, ack) => {
      if (typeof ack !== "function") return;
      try {
        if (q.type === "create" || q.type === "join") {
          if (active.has(socket)) throw Error("已有座位");
          let code = String(q.code).toUpperCase(),
            r: Room | undefined;
          if (q.type === "create") {
            if (rooms.size >= max) throw Error("房间已满");
            code = fresh();
            r = { code, players: [], v: 0, chat: [] };
          } else r = load(code);
          if (!r) throw Error("房间不存在或已过期");
          let i = r.players.findIndex((p) => !p.bot && p.token === q.token);
          if (i < 0) {
            if (r.party) throw Error("请从派对房入座");
            const name = cutName(String(q.name ?? ""), 12);
            if (!name) throw Error("请输入昵称");
            if (r.state || r.players.length >= 10)
              throw Error("已开局或已满员");
            i = r.players.push({ name, token: randomUUID(), bot: false }) - 1;
            r.v++;
            save(r);
          }
          rooms.set(code, r);
          active.set(socket, { r, i });
          void socket.join("rose:" + code);
          ack({ code, token: r.players[i].token });
          publish(r);
          return;
        }
        const a = active.get(socket);
        if (!a) throw Error("请重新入座");
        const { i, r } = a;
        if (q.type === "chat") {
          if (r.state?.phase === "夜幕") throw Error("夜间请保持安静");
          const msg = cutName(String(q.text ?? ""), 100);
          if (!msg) return ack({});
          r.chat = [
            ...r.chat.slice(-39),
            i + 1 + "号 " + r.players[i].name + "　" + msg,
          ];
        } else {
          const simultaneous =
            q.type === "move" &&
            q.x === -1 &&
            Number.isInteger(q.v) &&
            q.v >= (r.batch ?? r.v) &&
            q.v <= r.v &&
            (r.state?.phase === "夜幕" || r.state?.phase === "揭幕");
          if (q.v !== r.v && !simultaneous)
            throw Error("牌局已更新，请重新选择");
          if (
            q.type === "assist" &&
            i === assistantSeat(r) &&
            r.state &&
            Number.isInteger(q.x) &&
            !r.players[q.x]?.bot
          ) {
            const target = q.x;
            if (
              [...active.values()].some((a) => a.r === r && a.i === target) ||
              !choices(r.state, target).length
            )
              throw Error("仅可代走离线玩家的当前行动");
            const prev = r.state.phase;
            const options = choices(r.state, target);
            r.state = move(
              r.state,
              target,
              options[randomInt(options.length)],
              randomInt,
            );
            if (prev !== r.state.phase) r.batch = r.v + 1;
            r.chat = [
              ...r.chat.slice(-39),
              "系统 · " + (target + 1) + "号离线，由电脑随机代走一步",
            ];
          } else if (q.type === "move" && r.state) {
            const prev = r.state.phase;
            r.state = move(r.state, i, q.x, randomInt);
            if (prev !== r.state.phase) r.batch = r.v + 1;
          } else if (
            i === (r.host ?? 0) &&
            (!r.state || (!r.party && r.state.phase === "终局"))
          ) {
            if (!r.party && q.type === "bot" && r.players.length < 10)
              r.players.push({
                bot: true,
                name: "人偶" + (r.players.length + 1),
                token: "",
              });
            else if (!r.party && q.type === "remove" && r.players[q.x]?.bot)
              r.players.splice(q.x, 1);
            else if (q.type === "start") {
              r.state = deal(r.players.length, randomInt);
              r.chat = [];
              r.batch = r.v + 1;
            } else throw Error("无法执行");
            for (const a of active.values())
              if (a.r === r && q.type === "remove" && a.i > q.x) a.i--;
          } else throw Error("无权操作");
          r.v++;
        }
        save(r);
        ack({});
        publish(r);
      } catch (e) {
        ack({
          error:
            e instanceof Error && !/[/\\]/.test(e.message)
              ? e.message
              : "操作失败",
        });
      }
    });
  });

  const party = roseParty({ load, fresh, save, publish });
  return {
    rooms,
    party,
    has: (code: string) => !!load(code),
    // 没人在线时房间只在硬盘上，状态检查也要读得到
    get: (code: string) => load(code),
    locate(code: string, token?: string | null) {
      const r = load(code);
      return !!r && (!token || r.players.some((p) => p.token === token));
    },
  };
}
