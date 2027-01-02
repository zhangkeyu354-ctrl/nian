import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { attachCr } from "../src/cr-rooms.ts";
import { attachAg, loadAg } from "../src/ag-rooms.ts";
import { attachGh } from "../src/gh-rooms.ts";
import { attachMi } from "../src/mi-rooms.ts";
import { attachLd } from "../src/ld-rooms.ts";
import { landmarksParty } from "../src/party-adapters/ld.ts";
import { attachTt } from "../src/tt-rooms.ts";
import { takeTimeParty } from "../src/party-adapters/tt.ts";
import { attachBb } from "../src/bb-rooms.ts";
import { attachEd } from "../src/ed-rooms.ts";
import { bombBustersParty } from "../src/party-adapters/bb.ts";
import { eternalDecksParty } from "../src/party-adapters/ed.ts";
import { attachGd } from "../src/gd-rooms.ts";
import { attachTg } from "../src/tg-rooms.ts";
import { attachDy } from "../src/dy-rooms.ts";
import { attachFn } from "../src/fn-rooms.ts";
import { attachHg } from "../src/hg-rooms.ts";
import { attachMq } from "../src/mq-rooms.ts";
import { attachBw } from "../src/bw-rooms.ts";
import { attachFc } from "../src/fc-rooms.ts";
import { guandanParty } from "../src/party-adapters/gd.ts";
import { theGangParty } from "../src/party-adapters/tg.ts";
import { attachMt } from "../src/mt-rooms.ts";
import { muffinParty } from "../src/party-adapters/mt.ts";
import { collectParty } from "../src/party-adapters/dy.ts";
import { cubirdsParty } from "../src/party-adapters/fn.ts";
import { halliGalliParty } from "../src/party-adapters/hg.ts";
import { mascaradeParty } from "../src/party-adapters/mq.ts";
import { millionsParty } from "../src/party-adapters/bw.ts";
import { firstContactParty } from "../src/party-adapters/fc.ts";
import { attachGc } from "../src/gc-rooms.ts";
import { attachPq } from "../src/pq-rooms.ts";
import { petiquetteParty } from "../src/party-adapters/pq.ts";
import { goodCopParty } from "../src/party-adapters/gc.ts";
import { attachWl } from "../src/wl-rooms.ts";
import { woodlandParty } from "../src/party-adapters/wl.ts";
import { attachLv } from "../src/lv-rooms.ts";
import { attachCz } from "../src/cz-rooms.ts";
import { attachLoveLetter } from "../src/ll-rooms.ts";
import { attachParty } from "../src/party.ts";
import { coffeeParty } from "../src/party-adapters/cr.ts";
import { agricolaParty } from "../src/party-adapters/ag.ts";
import { grandHotelParty } from "../src/party-adapters/gh.ts";
import { miamsParty } from "../src/party-adapters/mi.ts";
import { lasVegasParty } from "../src/party-adapters/lv.ts";
import { czParty } from "../src/party-adapters/cz.ts";
import { attachScout } from "../src/scout-rooms.ts";
import { attachSplendor } from "../src/gm-rooms.ts";
import { attachFlip7 } from "../src/fl-rooms.ts";
import { attachWitsWagers } from "../src/ww-rooms.ts";
import { attachAbraca } from "../src/abraca-rooms.ts";
import { abracaWhatParty, abracaWhoParty } from "../src/party-adapters/abraca.ts";
import { what } from "../../../packages/abraca/src/what.ts";
import { who } from "../../../packages/abraca/src/who.ts";
import { attachDoodleDash } from "../src/dd-rooms.ts";
import { splendorParty } from "../src/party-adapters/gm.ts";
import { flip7Party } from "../src/party-adapters/fl.ts";
import { attachFlip7V } from "../src/fv-rooms.ts";
import { flip7VParty } from "../src/party-adapters/fv.ts";
import { witsWagersParty } from "../src/party-adapters/ww.ts";
import { doodleDashParty } from "../src/party-adapters/dd.ts";

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => { vi.useRealTimers(); for (const fn of cleanups.splice(0)) await fn(); });
const games = ["ab", "aw", "ag", "cr", "gh", "mi", "tt", "gc", "wl", "bb", "ed", "tg", "gd", "mt", "dy", "fn", "hg", "mq", "bw", "fc", "pq", "lv", "ld", "scout", "ll", "cz", "gm", "fl", "fv", "ww", "dd"] as const;
type Game = (typeof games)[number];
const emit = (s: Socket, event: string, data: object) => s.timeout(3000).emitWithAck(event, data);

async function table(game: Game) {
  // 农场主的规则模块首次在 Vitest 中转译可能超过 Socket.IO 的 3 秒应答期限。
  // 此处只测候场离席事务，先完成规则模块加载，仍保持原有的应答期限。
  if (game === "ag") await loadAg();
  const dir = mkdtempSync(join(tmpdir(), "party-leave-"));
  const http = createServer(), io = new Server(http), sockets: Socket[] = [];
  cleanups.push(async () => {
    sockets.forEach(s => s.disconnect());
    await io.close();
    rmSync(dir, { force: true, recursive: true });
  });
  const child = join(dir, game), opts = { maxRooms: 200, idleMs: 86_400_000 };
  // 这些断言只针对单次请求的事务；不要让后台轮询恰好替测试清掉遗留座位。
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const adapter = (() => {
    switch (game) {
      case "gm": return splendorParty(attachSplendor(io, child, opts));
      case "fl": {
        const table = attachFlip7(io, child, opts);
        return flip7Party(table.rooms, child, table.broadcast);
      }
      case "fv": {
        const table = attachFlip7V(io, child, opts);
        return flip7VParty(table.rooms, child, table.broadcast);
      }
      case "ww": {
        const table = attachWitsWagers(io, child, opts);
        return witsWagersParty(table.rooms, child, table.broadcast);
      }
      case "dd": {
        const table = attachDoodleDash(io, child, opts);
        return doodleDashParty(table.rooms, child, table.broadcast);
      }
      case "cr": return coffeeParty(attachCr(io, child, opts));
      case "ab": return abracaWhatParty(attachAbraca(io, what, child, opts));
      case "aw": return abracaWhoParty(attachAbraca(io, who, child, opts));
      case "ag": return agricolaParty(attachAg(io, child, opts));
      case "gh": return grandHotelParty(attachGh(io, child, opts));
      case "mi": return miamsParty(attachMi(io, child, opts));
      case "ld": return landmarksParty(attachLd(io, child, opts));
      case "pq": return petiquetteParty(attachPq(io, child, opts));
      case "tt": return takeTimeParty(attachTt(io, child, opts));
      case "wl": return woodlandParty(attachWl(io, child, opts));
      case "bb": return bombBustersParty(attachBb(io, child, opts));
      case "ed": return eternalDecksParty(attachEd(io, child, opts));
      case "gd": return guandanParty(attachGd(io, child, opts));
      case "tg": return theGangParty(attachTg(io, child, opts));
      case "mt": return muffinParty(attachMt(io, child, opts));
      case "dy": return collectParty(attachDy(io, child, opts));
      case "fn": return cubirdsParty(attachFn(io, child, opts));
      case "mq": return mascaradeParty(attachMq(io, child, opts));
      case "fc": return firstContactParty(attachFc(io, child, opts));
      case "bw": return millionsParty(attachBw(io, child, opts));
      case "hg": return halliGalliParty(attachHg(io, child, opts));
      case "gc": return goodCopParty(attachGc(io, child, opts));
      case "lv": return lasVegasParty(attachLv(io, child, opts));
      case "ll": return attachLoveLetter(io, child, opts).adapter;
      case "scout": return attachScout(io, child, opts).adapter;
      case "cz": return czParty(attachCz(io, child, opts));
    }
  })();
  const store = attachParty(io, join(dir, "party"), [adapter]);
  vi.useRealTimers();
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const port = (http.address() as { port: number }).port;
  const open = async () => {
    const s = connect("http://127.0.0.1:" + port, { transports: ["websocket"], reconnection: false });
    sockets.push(s);
    await new Promise<void>((resolve, reject) => { s.once("connect", resolve); s.once("connect_error", reject); });
    return s;
  };
  const people = [];
  let code = "";
  // 能一个人玩的游戏也要留下至少两人，才验得到剩余座位的对应关系。
  for (const name of ["甲", "乙", "丙", "丁", "戊"].slice(0, Math.max(2, adapter.min) + 1)) {
    const parent = await open();
    const a = await emit(parent, code ? "party:join" : "party:create", { code, name });
    expect(a.ok).toBe(true);
    code = a.code;
    people.push({ parent, name, auth: { code, token: a.token }, id: a.memberId });
  }
  expect((await emit(people[0].parent, "party:start", { ...people[0].auth, game })).ok).toBe(true);
  const seats = await Promise.all(people.map(async p => {
    const { enter } = await emit(p.parent, "party:sync", p.auth);
    const socket = await open();
    const auth = { code: enter.code, token: enter.token };
    const updates: number[] = [];
    socket.on(game + ":update", snapshot => updates.push(snapshot.players?.length));
    const view = async () => (await emit(socket, game + ":join", auth)).snapshot;
    const act = async (type: string) => {
      const s = await view();
      const route = { ab: "act", aw: "act", ag: "act", cr: "act", gh: "act", mi: "act", tt: "act", gc: "act", wl: "act", bb: "act", ed: "act", tg: "act", gd: "act", mt: "act", dy: "act", fn: "act", hg: "act", mq: "act", bw: "act", fc: "act", pq: "act", lv: "act", ld: "act", ll: "act", scout: "action", cz: "lobby", gm: "lobby", fl: "action", fv: "action", ww: "action", dd: "action" };
      const scout = game === "scout" ? { epoch: s.gameEpoch, round: 0 } : {};
      return emit(socket, game + ":" + route[game], { ...auth, version: s.version, seq: s.nextSeq, ...scout, action: game === "ag" ? { t: type } : { type } });
    };
    return { ...p, view, act, updates };
  }));
  return { store, code, seats };
}

describe.each(games)("%s 房间候场主动离开", game => {
  it.each([1, 0])("席位 %i 离开后只保留其余玩家，仍能开局且积分座次一一对应", async index => {
    const { seats } = await table(game);
    const gone = seats[index], retained = seats.filter(p => p !== gone);
    // 一种情况是还没下载完子桌就退派对；另一种是已经进入子桌的房主主动离开。
    for (const p of index === 0 ? seats : retained) await p.view();
    expect((await emit(gone.parent, "party:leave", gone.auth)).ok).toBe(true);
    const [host, guest] = retained;
    const sync = async () => (await emit(host.parent, "party:sync", host.auth)).snapshot;
    const party = await sync();
    expect(party.hostId).toBe(host.id);
    expect.soft(party.status.seatMemberIds).toEqual(retained.map(p => p.id));
    if (["gm", "fl", "fv", "ww", "dd"].includes(game)) {
      // 已打开的子桌要收到新人数和权限，不能依靠重进房间刷新。
      await vi.waitFor(() => expect(host.updates).toContain(retained.length));
    }
    const lobby = await host.view();
    expect.soft(lobby.players.map((p: { name: string }) => p.name)).toEqual(retained.map(p => p.name));
    if (game === "scout") expect((await guest.act("READY_LOBBY")).ok).toBe(true);
    const start = await host.act("START");
    expect(start.ok, start.error).toBe(true);
    const match = await host.view();
    expect(game === "ll" ? match.table : match.view).toBeTruthy();
    // 局中同一操作不能删除已发牌座位或移动积分索引。
    expect((await emit(guest.parent, "party:leave", guest.auth)).ok).toBe(true);
    expect((await sync()).status.seatMemberIds).toEqual(retained.map(p => p.id));
    expect((await host.view()).players).toHaveLength(retained.length);
  });

  it("暂离与保存失败均不应丢席", async () => {
    const { store, seats, code } = await table(game);
    const [host, guest] = seats;
    await guest.view();
    const before = (await host.view()).players;
    expect((await emit(guest.parent, "party:pause", guest.auth)).ok).toBe(true);
    expect((await host.view()).players).toEqual(before);
    expect((await emit(guest.parent, "party:resume", guest.auth)).ok).toBe(true);
    const save = vi.spyOn(store, "save").mockImplementationOnce(() => { throw Error("模拟存档失败"); });
    try {
      const result = await emit(guest.parent, "party:leave", guest.auth);
      expect(result.ok).toBe(false);
      expect(store.get(code).members.map(m => m.id)).toEqual(seats.map(p => p.id));
      expect((await host.view()).players).toEqual(before);
      expect((await emit(guest.parent, "party:sync", guest.auth)).ok).toBe(true);
    } finally { save.mockRestore(); }
  });
});
