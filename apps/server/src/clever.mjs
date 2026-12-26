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
  score,
} from "../../web/public/clever/engine.js";
const valid = /^[A-Z2-9]{6}$/;
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const generate = () =>
  Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(
    "",
  );
/** 掉线多久以后由电脑代走，免得一个人断线全桌干等 */
const AWAY_MS = 45_000;
const cleanName = (v) =>
  typeof v === "string"
    ? Array.from(v.replace(/[\p{C}<>]/gu, "").trim())
        .slice(0, 10)
        .join("")
    : "";
const best = (x) => Math.max(...x.areas);
/** 终局名次：先比总分，同分比最高的一区，再相同就并列。没打完返回 null */
export function cleverResult(r) {
  if (r?.state?.phase !== "end") return null;
  const list = r.state.people.map((p, i) => ({ ...score(r.state, p), i }));
  const beats = (a, b) =>
    a.total > b.total || (a.total === b.total && best(a) > best(b));
  return {
    ranking: list
      .toSorted((a, b) => b.total - a.total || best(b) - best(a) || a.i - b.i)
      .map((x) => x.i),
    points: list.map(
      (x) => list.length - list.filter((y) => beats(y, x)).length,
    ),
  };
}
/** 代走一步：有得填就挑当下最值的，额外行动不替人花 */
export function autoStep(s) {
  const list = player(s).q.length || s.phase !== "extra" ? moves(s) : [];
  if (!list.length) return next(s);
  const who = s.who;
  let pick = list[0],
    top = -Infinity;
  for (const m of list) {
    const t = structuredClone(s);
    play(t, m);
    const p = t.people[who],
      v = score(t, p).total + p.q.length * 6 + p.fox * 5;
    if (v > top) {
      top = v;
      pick = m;
    }
  }
  play(s, pick);
}
const integer = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
export function attachClever(io, dir, maxRooms, idleMs, owned = () => false) {
  const ns = io.of("/clever"),
    rooms = new Map(),
    connections = new Map();
  mkdirSync(dir, { recursive: true });
  const path = (code) => join(dir, code + ".json");
  // 候场时有人离开座位号会变，所以连接按座位凭证记
  const key = (code, token) => code + ":" + token;
  const online = (r, i) => connections.has(key(r.code, r.players[i].token));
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
        !r.players.some((_, i) => online(r, i)) &&
        !owned(code)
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
  const away = new Map();
  const helper = setInterval(() => {
    const now = Date.now();
    for (const [code, old] of rooms) {
      const s = old.state;
      if (!s || s.phase === "end") continue;
      const here = old.players.some((_, i) => online(old, i));
      // 全桌都不在就停着等，有人回来再重新数
      if (!here || online(old, s.who)) {
        away.delete(code);
        continue;
      }
      const seen = away.get(code);
      if (seen?.who !== s.who) {
        away.set(code, { who: s.who, at: now });
        continue;
      }
      if (now - seen.at < AWAY_MS) continue;
      try {
        const r = structuredClone(old);
        autoStep(r.state);
        r.rev++;
        save(r);
        broadcast(r);
      } catch (e) {
        console.error("clever helper", e.message);
      }
    }
    for (const code of away.keys()) if (!rooms.has(code)) away.delete(code);
  }, 1500);
  helper.unref();
  io.httpServer.once("close", () => {
    clearInterval(timer);
    clearInterval(helper);
  });
  const hostSeat = (r) =>
    Math.max(
      0,
      r.players.findIndex((p) => p.id === r.hostId),
    );
  function view(r) {
    return {
      host: hostSeat(r),
      party: !!r.party,
      code: r.code,
      id: r.id,
      n: r.n,
      rev: r.rev,
      state: r.state,
      players: r.players.map(({ name }, i) => ({ name, online: online(r, i) })),
    };
  }
  function broadcast(r) {
    const v = view(r);
    r.players.forEach((p, seat) =>
      connections.get(key(r.code, p.token))?.emit("room", { ...v, seat }),
    );
  }
  function newRoom(id, n) {
    if (rooms.size >= maxRooms) throw Error("房间已满，请稍后再试");
    let code = generate();
    while (rooms.has(code)) code = generate();
    return { code, id, n, players: [], rev: 0, state: null };
  }
  function sit(r, name) {
    const p = {
      id: randomBytes(8).toString("hex"),
      name: cleanName(name) || "玩家 " + (r.players.length + 1),
      token: randomBytes(32).toString("hex"),
    };
    r.players.push(p);
    r.hostId ??= p.id;
    return { token: p.token, playerId: p.id };
  }
  ns.on("connection", (socket) => {
    let mine = "",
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
          let r;
          if (op === "create") {
            if (!integer(msg.id, 0, 8) || !integer(msg.n, 2, 4))
              return fail("请选择版本及 2 至 4 人");
            if (rooms.size >= maxRooms) return fail("房间已满，请稍后再试");
            r = newRoom(msg.id, msg.n);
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
            if (!r.players.some((p) => p.token === msg.token))
              return fail("无法恢复座位，请用原设备重连");
            mine = msg.token;
          } else {
            if (r.party) return fail("请从房间进入");
            if (r.state || r.players.length >= r.n)
              return fail("房间已满或已开局");
            mine = sit(r, msg.name).token;
          }
          save(r);
          code = r.code;
          const old = connections.get(key(code, mine));
          connections.set(key(code, mine), socket);
          socket.join("clever:" + code); // 网站统计按这个名字数在玩的牌桌
          if (old) {
            old.emit("replaced");
            old.disconnect(true);
          }
          const seat = r.players.findIndex((p) => p.token === mine);
          respond({ ...view(r), token: mine, seat });
          broadcast(r);
          return;
        }
        const live = rooms.get(code);
        const seat = live?.players.findIndex((p) => p.token === mine) ?? -1;
        if (seat < 0 || connections.get(key(code, mine)) !== socket)
          return fail("座位已失效");
        const r = structuredClone(live),
          s = r.state;
        if (op === "board") {
          if (seat !== hostSeat(r) || s || !integer(msg.id, 0, 8))
            return fail("只有房主能在开局前换计分盘");
          r.id = msg.id;
        } else if (op === "start") {
          if (r.party && s) return fail("请在房间里再开一局");
          if (r.party) r.n = r.players.length;
          if (
            seat !== hostSeat(r) ||
            (s && s.phase !== "end") ||
            r.n < 2 ||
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
        respond({ ...view(r), seat });
        broadcast(r);
      } catch (e) {
        console.error("clever command", e.message);
        fail("房间暂不可用，请稍后重试");
      }
    });
    socket.on("disconnect", () => {
      if (connections.get(key(code, mine)) !== socket) return;
      connections.delete(key(code, mine));
      const r = rooms.get(code);
      if (r) {
        r.updated = Date.now();
        broadcast(r);
      }
    });
  });
  /** 房间（派对）用的接口：座位由房间分配，不走邀请链接 */
  return {
    rooms,
    createParty(names, hostIndex = 0, id = 0) {
      const r = newRoom(id, 4);
      r.party = true;
      const seats = names.map((name) => sit(r, name));
      r.hostId = (seats[hostIndex] ?? seats[0]).playerId;
      save(r);
      return { code: r.code, seats };
    },
    joinParty(code, name) {
      const old = rooms.get(code);
      if (!old?.party || old.state || old.players.length >= 4) return null;
      const r = structuredClone(old),
        seat = sit(r, name);
      r.rev++;
      save(r);
      broadcast(r);
      return seat;
    },
    setPartyHost(code, id) {
      const old = rooms.get(code);
      if (!old || old.hostId === id || !old.players.some((p) => p.id === id))
        return;
      const r = { ...old, hostId: id, rev: old.rev + 1 };
      save(r);
      broadcast(r);
    },
    /** 候场时离开：先让座，外层存档失败可以退回 */
    leaveParty(seat) {
      const old = rooms.get(seat.code);
      if (
        !old ||
        old.state ||
        !old.players.some((p) => p.token === seat.token && p.id === seat.playerId)
      )
        return;
      const r = {
        ...old,
        rev: old.rev + 1,
        players: old.players.filter((p) => p.id !== seat.playerId),
      };
      if (r.hostId === seat.playerId) r.hostId = r.players[0]?.id;
      save(r);
      return {
        commit() {
          const gone = connections.get(key(old.code, seat.token));
          connections.delete(key(old.code, seat.token));
          gone?.disconnect(true);
          broadcast(rooms.get(old.code) ?? r);
        },
        rollback() {
          save({ ...old, rev: r.rev + 1 });
        },
      };
    },
  };
}
