import { recipeProfiles } from "../../../packages/threshold/src/recipes.ts";
// Local only. Never import from the website entrypoint.
import { createServer } from "node:http";
import { randomInt } from "node:crypto";
import {
  existsSync,
  readFileSync,
  mkdirSync,
  readdirSync,
  statSync,
  mkdtempSync,
  writeFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { Server, type Socket } from "socket.io";
import { attachParty } from "./party.ts";
import { partyOwnsRoom, partyOwnsSeat } from "./token-room-lifecycle.ts";
import { PrivateTable, privateTableParty, type TableData } from "./private-table.ts";
import {
  createResponseLab,
  selectedEditionRules,
  type Card,
} from "../../../packages/threshold/src/engine.ts";

import { journalWorkshop, type WorkshopOptions } from "./journal-workshop.ts";
import { compileDeckCheck } from "../../../packages/threshold/src/deck-check.ts";
type H = { cards: Card[]; known: Card[] };
export function startThresholdPreview(
  root = mkdtempSync(join(tmpdir(), "threshold-")),
  workshop?: WorkshopOptions,
  trial?: "seal" | { deckCheck: unknown },
) {
  if (trial !== undefined && workshop)
    throw Error("演练须使用独立目录与独立服务");
  const sealRoom = trial==="seal";
  const deckCheck = trial && trial!=="seal" ? compileDeckCheck(trial.deckCheck) : undefined;
  const supplement = workshop && journalWorkshop(workshop);
  mkdirSync(root, { recursive:true, mode: 0o700 });
  const proof = join(root, ".deck-check");
  if (existsSync(proof)) {
    if (!deckCheck || readFileSync(proof, "utf8") !== deckCheck.summary.key)
      throw Error("此目录已绑定另一牌表或服务，请使用独立空目录");
  } else if (deckCheck) {
    if (readdirSync(root).length) throw Error("验牌台需单独空目录");
    writeFileSync(proof, deckCheck.summary.key, { flag: "wx", mode: 0o600 });
  }
  const template = readFileSync(
    new URL("../../../scripts/threshold-preview.html", import.meta.url),"utf8",
  );
  const descriptor = deckCheck ? ' data-deck-check="' +
    encodeURIComponent(JSON.stringify({
      key: deckCheck.summary.key, edition: deckCheck.summary.edition,
      sizes: deckCheck.summary.sizes,
    })) + '"' :
    sealRoom ? ' data-private-trial="seal"' : "";
  const html = descriptor ? template.replace('<html lang="zh-CN">', '<html lang="zh-CN"' + descriptor + '>') : template;
  const workshopClient = readFileSync(
    new URL("../../../scripts/threshold-workshop.js", import.meta.url),
  );
  const http = createServer((req, res) => {
    const route = req.url?.split("?", 1)[0];
    res.setHeader("Cache-Control","no-store");
    if (route === "/threshold-workshop.js") {
      res.setHeader("Content-Type", "text/javascript; charset=utf-8");
      res.end(workshopClient);
    } else if (route === "/recipes.json") {
      if (sealRoom || deckCheck) {
        res.setHeader("Content-Type","application/json; charset=utf-8");
        res.end("{}");
        return;
      }
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(
        JSON.stringify(
          Object.fromEntries(
            Object.entries(recipeProfiles).map(([id, sides]) => [
              id,
              Object.keys(sides).map(Number),
            ]),
          ),
        ),
      );
    } else if (route === "/") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(html);
    } else {
      res.statusCode = 404;
      res.end();
    }
  });
  // Socket.IO initiates HTTP shutdown before its close promise resolves, but
  // does not await the actual close event. A restore must not race this event.
  class PreviewServer extends Server {
    override async close(fn?: (err?: Error) => void) {
      const stopped = http.listening
        ? new Promise<void>(done => http.once("close", done))
        : undefined;
      await super.close(fn);
      if (stopped) {
        // A browser can speculatively open a TCP connection without sending a
        // request. Stop accepting connections first, then drain those sockets;
        // Socket.IO already closed its transports in super.close().
        http.closeAllConnections();
        await stopped;
      }
    }
  }
  const io = new PreviewServer(http);
  const rooms = new Map<string, PrivateTable<H>>(),
    limits = { min: 2, max: deckCheck?.summary.maxSeats ?? (sealRoom ? 5 : 10) };
  function detach(socket: Socket, code?: string, reason?: string) {
    const b = socket.data.threshold;
    if (!b || (code && b.code !== code)) return;
    delete socket.data.threshold;
    b.disconnect?.();
    if (reason) socket.emit("threshold:detached", { code: b.code, reason });
    return b.code as string;
  }
  function canView(r: PrivateTable<H>, token?: string) {
    if (r.party && !partyOwnsRoom(io,"threshold",r.code)) return false;
    if (token===undefined) return true;
    const seat=r.seat(token);
    return seat>=0 && (!r.party ||
      partyOwnsSeat(io,"threshold",r.code,r.view().seats[seat].id,token));
  }
  const publish = (r: PrivateTable<H>) => {
    for (const socket of io.sockets.sockets.values()) {
      const binding = socket.data.threshold;
      if (binding?.code !== r.code) continue;
      if (canView(r,binding.token)) socket.emit("threshold:view", r.view(binding.token));
      else detach(socket,r.code,"原座位或子房已关闭");
    }
  };
  function build(code:string, party:boolean, saved?:TableData<H>) {
    const path = join(root, code + ".json");
    if (saved && saved.phase !== "waiting") {
      const profile = saved.internal as {edition?:string;sealTrial?:number;deckCheckKey?:string}|undefined;
      if ((profile?.sealTrial === 1)!==sealRoom ||
          (sealRoom && profile?.edition!=="fixture") ||
          profile?.deckCheckKey !== deckCheck?.summary.key)
        throw Error("存档与当前试验不符");
      deckCheck?.verify(saved);
    }
    const r = new PrivateTable(
      code, party, limits, deckCheck?.rules ?? (sealRoom ? createResponseLab() : selectedEditionRules()),
      (d) => {
        try {
          writeFileSync(path + ".tmp", JSON.stringify(d), { mode: 0o600 });
          renameSync(path + ".tmp", path);
        } catch {
          // The previous snapshot and version remain authoritative.
          throw Error("未能保存，操作尚未生效，请重试");
        }
      },saved,supplement,
    );
    // Reject unreadable projections before accepting any connections.
    if (saved) for (const seat of saved.seats) r.view(seat.token);
    rooms.set(code,r);
    return r;
  }
  function create(party: boolean) {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let code;
    do {
      code = Array.from(
        { length: 4 },
        () => alphabet[randomInt(alphabet.length)],
      ).join("");
    } while (rooms.has(code) || existsSync(join(root, code + ".json")));
    return build(code,party);
  }
  const drop = (r: PrivateTable<H>) => {
    rmSync(join(root, r.code + ".json"), { force: true });
    rooms.delete(r.code);
    for (const socket of io.sockets.sockets.values())
      detach(socket,r.code,"房主已关闭牌桌");
  };
  const parties = attachParty(io, join(root, "party"), [
    privateTableParty(
      "threshold",
      limits,
      rooms,
      () => create(true),
      drop,
      publish,
    ),
  ]);
  // The shared party reconciler has an unref'ed periodic sweep. Once this
  // local preview is closed it must no longer see old parties, or it could
  // settle a previous game into a freshly restored directory. Never erase files.
  const maintenance = setInterval(() => {
    for (const r of rooms.values()) {
      try {
        if (r.sweepOrdinaryHost() || (r.party && !partyOwnsRoom(io,"threshold",r.code))) publish(r);
      } catch { /* A failed save keeps the current host authoritative. */ }
    }
  }, 1000);
  maintenance.unref();
  http.once("close", () => {
    clearInterval(maintenance);
    parties.rooms.clear();
    parties.chats.clear();
    rooms.clear();
  });
  for (const file of readdirSync(root,{withFileTypes:true})) {
    if (!file.isFile() || !/^[A-HJ-NP-Z2-9]{4}\.json$/.test(file.name)) continue;
    try {
      const path=join(root,file.name);
      if (statSync(path).size>4_000_000) continue;
      const saved=JSON.parse(readFileSync(path,"utf8")) as TableData<H>;
      const code=file.name.slice(0,4);
      if (!saved.seats?.length || saved.code!==code || typeof saved.party!=="boolean") continue;
      if (saved.party && !partyOwnsRoom(io,"threshold",code)) continue;
      build(code,saved.party,saved);
    } catch { /* Damaged snapshots never create a room or grant a seat. */ }
  }
  io.on("connection", (socket) => {
    const leave = () => {
      const code = detach(socket);
      const r = code && rooms.get(code);
      if (r) publish(r);
    };
    function bind(r: PrivateTable<H>, token?: string) {
      if (!canView(r,token)) throw Error(r.party ? "房间座位已关闭" : "入座凭证无效");
      leave();
      socket.data.threshold = {
        code: r.code,
        token,
        disconnect: token ? r.connect(token) : null,
      };
      publish(r);
      return { code: r.code, token, snapshot: r.view(token) };
    }
    function room(code: string) {
      const r = rooms.get(code);
      if (!r || (r.party&&!partyOwnsRoom(io,"threshold",r.code))) throw Error("房间不存在");
      return r;
    }
    function handle(name: string, fn: (p: any) => unknown) {
      socket.on("threshold:" + name, (p, ack) => {
        if (typeof ack !== "function") return;
        try {
          ack({ ok: true, ...(fn(p) as object) });
        } catch (e) {
          ack({ ok: false, error: e instanceof Error ? e.message : String(e) });
        }
      });
    }
    handle("create", (p) => {
      if (typeof p?.name !== "string" || !p.name.trim())
        throw Error("请填写昵称");
      const r = create(false);
      try {
        return bind(r, r.claim(p.name).token);
      } catch (e) {
        drop(r);
        throw e;
      }
    });
    handle("join", (p) => {
      const r = room(typeof p?.code==="string"?p.code.trim().toUpperCase():"");
      if (!p.token && r.party && p.name) throw Error("请从房间入座");
      return bind(r, p.token ?? (p.name ? r.claim(p.name).token : undefined));
    });
    handle("leave", (p) => {
      const b=socket.data.threshold, r=room(b?.code);
      if (r.party) throw Error("请从房间顶栏返回");
      if (!canView(r,b.token)) throw Error("原座位已关闭");
      if (!b.token || r.phase!=="waiting") {
        leave();
        return { preserved:!!b.token };
      }
      r.dispatch(b.token,p?.version,{type:"LEAVE"});
      detach(socket,r.code);
      if (r.size) publish(r);
      else drop(r);
      return { preserved:false };
    });
    handle("dissolve", (p) => {
      const b=socket.data.threshold, r=room(b?.code);
      if (!r.normalOwner(b.token,p?.version)) throw Error("只有当前普通房房主可解散，请确认房间状态");
      drop(r);
      return {};
    });
    handle("act", (p) => {
      const b = socket.data.threshold;
      if (!b?.token) throw Error("请先入座");
      const r = room(b.code);
      if (!canView(r,b.token)) throw Error("原座位已关闭");
      if (p?.command?.type==="LEAVE") throw Error("请使用离开房间");
      r.dispatch(b.token, p?.version, p?.command);
      publish(r);
      return {};
    });
    socket.on("disconnect", leave);
  });
  return { http, io };
}
if (process.argv[1]?.endsWith("threshold-preview.ts")) {
  const port=Number(process.env.PORT??3498);
  const directory=process.env.TABLE_PREVIEW_DATA||join(homedir(),".local","state","private-table-preview",String(port));
  const { http } = startThresholdPreview(directory);
  http.listen(Number(process.env.PORT ?? 3498), "127.0.0.1", () =>
    console.log("本地原型：http://127.0.0.1:" + (process.env.PORT ?? 3498)),
  );
}
