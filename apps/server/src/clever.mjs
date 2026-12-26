import { randomBytes, randomInt } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import {
  start,
  moves,
  next,
  play,
  player,
} from "../../web/public/clever/engine.js";
const valid = /^[A-Z2-9]{6}$/;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const generate = () =>
  Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(
    "",
  );
const integer = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
export function attachClever(io, dir, maxRooms, idleMs) {
  const ns = io.of("/clever"),
    rooms = new Map(),
    connections = new Map();
  mkdirSync(dir, { recursive: true });
  const path = (code) => join(dir, code + ".json");
  const key = (code, i) => code + ":" + i;
  const online = (r, i) => connections.has(key(r.code, i));
  function save(r) {
    r.updated = Date.now();
    const file = path(r.code);
    writeFileSync(file + ".tmp", JSON.stringify(r), { mode: 0o600 });
    renameSync(file + ".tmp", file);
    rooms.set(r.code, r);
  }
  function sweep() {
    for (const [code, r] of rooms)
      if (
        Date.now() - r.updated > idleMs &&
        !r.players.some((_, i) => online(r, i))
      ) {
        try {
          if (existsSync(path(code))) unlinkSync(path(code));
          rooms.delete(code);
        } catch (e) {
          console.error("clever cleanup", e.message);
        }
      }
  }
  for (const f of readdirSync(dir)) {
    if (!/^[A-Z2-9]{6}\.json$/.test(f)) continue;
    try {
      const r = JSON.parse(readFileSync(join(dir, f), "utf8"));
      if (f === r.code + ".json" && Array.isArray(r.players))
        rooms.set(r.code, r);
    } catch (e) {
      console.error("clever restore", f, e.message);
    }
  }
  sweep();
  const timer = setInterval(sweep, 600000);
  timer.unref();
  io.httpServer.once("close", () => clearInterval(timer));
  function view(r) {
    return {
      code: r.code,
      id: r.id,
      n: r.n,
      rev: r.rev,
      state: r.state,
      players: r.players.map(({ name }, i) => ({ name, online: online(r, i) })),
    };
  }
  function broadcast(r) {
    ns.to(r.code).emit("room", view(r));
  }
  ns.on("connection", (socket) => {
    let seat = -1,
      code = "",
      last = Date.now(),
      budget = 60;
    socket.on("command", (msg, respond) => {
      if (typeof respond !== "function") return;
      const fail = (error) => respond({ error });
      const now = Date.now();
      budget = Math.min(60, budget + (now - last) / 100);
      last = now;
      if (--budget < 0) return fail("操作太快，请稍后再试");
      try {
        if (!msg || typeof msg.op !== "string") return fail("无效操作");
        const { op } = msg;
        if (!code) {
          let r, i;
          if (op === "create") {
            if (!integer(msg.id, 0, 8) || !integer(msg.n, 2, 4))
              return fail("请选择版本及 2 至 4 人");
            if (rooms.size >= maxRooms) return fail("房间已满，请稍后再试");
            let c = generate();
            while (rooms.has(c)) c = generate();
            r = {
              code: c,
              id: msg.id,
              n: msg.n,
              players: [],
              rev: 0,
              state: null,
            };
          } else {
            if (
              !["join", "resume"].includes(op) ||
              typeof msg.code !== "string" ||
              !valid.test(msg.code) ||
              !rooms.has(msg.code)
            )
              return fail("找不到房间，请核对房号");
            r = structuredClone(rooms.get(msg.code));
          }
          if (op === "resume") {
            i = r.players.findIndex((p) => p.token === msg.token);
            if (i < 0) return fail("无法恢复座位，请用原设备重连");
          } else {
            if (r.state || r.players.length >= r.n)
              return fail("房间已满或已开局");
            i = r.players.length;
            const name =
              typeof msg.name === "string"
                ? Array.from(msg.name.replace(/[\p{C}<>]/gu, "").trim())
                    .slice(0, 10)
                    .join("")
                : "";
            r.players.push({
              name: name || "玩家 " + (i + 1),
              token: randomBytes(32).toString("hex"),
            });
          }
          save(r);
          code = r.code;
          seat = i;
          const old = connections.get(key(code, i));
          connections.set(key(code, i), socket);
          if (old) {
            old.emit("replaced");
            old.disconnect(true);
          }
          socket.join(code);
          respond({ ...view(r), token: r.players[i].token, seat });
          broadcast(r);
          return;
        }
        if (connections.get(key(code, seat)) !== socket)
          return fail("座位已失效");
        const r = structuredClone(rooms.get(code)),
          s = r.state;
        if (op === "start") {
          if (
            seat !== 0 ||
            (s && s.phase !== "end") ||
            r.players.length !== r.n ||
            r.players.some((_, i) => !online(r, i))
          )
            return fail("请房主等所有玩家到齐后开局");
          r.state = start(r.id, r.n);
        } else {
          if (!s || s.phase === "end" || s.who !== seat || msg.rev !== r.rev)
            return fail("回合已更新，请按最新盘面操作");
          const p = player(s);
          if (op === "play") {
            const choices = moves(s);
            if (!integer(msg.index, 0, choices.length - 1))
              return fail("落点无效");
            play(s, choices[msg.index]);
          } else if (op === "next") {
            if (p.q.length && moves(s).length) return fail("请先结算奖励");
            next(s);
          } else if (
            op === "reroll" &&
            !p.q.length &&
            s.phase === "active" &&
            p.stock.reroll
          )
            next(s, "reroll");
          else if (
            op === "return" &&
            !p.q.length &&
            s.phase === "roll" &&
            p.stock.return &&
            s.tray.includes(msg.d)
          )
            next(s, "return", msg.d);
          else return fail("不能使用这项行动");
        }
        r.rev++;
        save(r);
        respond(view(r));
        broadcast(r);
      } catch (e) {
        console.error("clever command", e.message);
        fail("房间暂不可用，请稍后重试");
      }
    });
    socket.on("disconnect", () => {
      if (connections.get(key(code, seat)) !== socket) return;
      connections.delete(key(code, seat));
      const r = rooms.get(code);
      if (r) {
        r.updated = Date.now();
        broadcast(r);
      }
    });
  });
  return rooms;
}
