// Local Socket.IO protocol checks against the real base-game engine/catalog. No public server, fixtures or seeded client knobs.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as openSocket, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { CA_EVENTS as E, CA_OFFLINE_MS, CA_VOTE_MS, CA_ONLINE_REPLY_MS, type CaAck, type CaCommand } from "../../../packages/shared/src/ca-protocol.ts";
import { BASE_CATALOG } from "../../../packages/shared/src/ca/ca-catalog.ts";
import { chooseAutoAction, createGame, winningSeats, type Catalog } from "../../../packages/shared/src/ca/engine.ts";
import { attachCascadia, CaRoom, CA_BOT_MS } from "../src/ca-rooms.ts";
import { caParty } from "../src/party-adapters/ca.ts";
import { attachParty } from "../src/party.ts";

const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { for (const f of cleanup.splice(0).reverse()) await f(); });
const wait = () => new Promise<void>(r => setTimeout(r, 5));
async function until(check: () => boolean) {
  for (let n = 0; n < 100 && !check(); n++) await wait();
  expect(check()).toBe(true);
}
type Seat = { code: string; token: string; playerId: string };
type PAck = { ok: boolean; error?: string; code: string; token: string; memberId: string; enter?: Seat };
const ack = <T = CaAck>(s: Socket, event: string, payload: object): Promise<T> => s.timeout(4000).emitWithAck(event, payload);
function ok<T extends { ok: boolean; error?: string }>(reply: T) { expect(reply.ok, reply.error).toBe(true); return reply; }
function seat(reply: CaAck): Seat { ok(reply); expect(reply.code && reply.token && reply.playerId).toBeTruthy(); return { code: reply.code!, token: reply.token!, playerId: reply.playerId! }; }
async function lab(options: { max?: number; catalog?: Catalog | null; root?: string } = {}) {
  const root = options.root ?? mkdtempSync(join(tmpdir(), "ca-local-tests-"));
  const http = createServer(), io = new Server(http);
  const sockets: Socket[] = [], clock = { now: 10_000_000 };
  const ca = attachCascadia(io, join(root, "ca"), { maxRooms: options.max ?? 20, idleMs: 25 * 60_000, clock: () => clock.now,
    parentFor: child => [...party.rooms.values()].find(r => r.status.type === "IN_GAME" && r.status.code === child && r.status.game === "ca")?.code,
  }, options.catalog === undefined ? BASE_CATALOG : options.catalog);
  const adapter = caParty(ca);
  const party = attachParty(io, join(root, "party"), [adapter]);
  ca.restore();
  await new Promise<void>(r => http.listen(0, "127.0.0.1", r));
  const url = "http://127.0.0.1:" + (http.address() as { port: number }).port;
  const dial = async () => {
    const s = openSocket(url, { transports: ["websocket"], forceNew: true, reconnection: false }); sockets.push(s);
    await new Promise<void>((resolve, reject) => { s.once("connect", resolve); s.once("connect_error", reject); }); return s;
  };
  let closed = false;
  const shut = async () => {
    if (closed) return;
    closed = true; for (const s of sockets) s.disconnect();
    await new Promise<void>(r => io.close(() => r()));
  };
  cleanup.push(async () => { await shut(); if (!options.root) rmSync(root, { recursive: true, force: true }); });
  return { root, ca, party, adapter, clock, dial, shut };
}
const create = async (s: Socket, name = "青杉", requestId = randomBytes(24).toString("hex")) =>
  seat(await ack(s, E.create, { name, requestId }));
const claim = async (s: Socket, code: string, name: string) => {
  ok(await ack(s, E.join, { code })); return seat(await ack(s, E.claim, { code, name }));
};
const view = async (s: Socket, p: Seat) => ok(await ack(s, E.join, p)).snapshot!;
const act = async (s: Socket, p: Seat, command: CaCommand) => {
  const v = await view(s, p); return ack(s, E.act, { ...p, version: v.version, command });
};

describe("卡斯卡迪亚 · 真实协议 / 保存 / 人机", () => {
  it("普通单人20回合真实结算、重复操作不再落子、合法再开、暗堆从不下发", async () => {
    const { ca, dial } = await lab(), h = await dial();
    const key = randomBytes(24).toString("hex"), p = await create(h, "松鸦", key);
    expect(await create(h, "松鸦", key)).toEqual(p); expect(ca.rooms.size).toBe(1);
    const options = { mode: "standard" as const, cards: { bear: "B" as const, salmon: "C" as const } };
    let v = ok(await act(h, p, { type: "START", options })).snapshot!;
    expect(v.info?.cards).toMatchObject(options.cards);
    expect(v.deadline).toBeNull();
    expect(v.lastPlacement).toBeUndefined();
    const observer = await dial();
    const publicTable = ok(await ack(observer, E.join, { code: p.code })).snapshot!;
    expect(publicTable.me).toBe(-1);
    const wire = JSON.stringify(publicTable), secret = ca.rooms.get(p.code)!.file.state!.deck[0].id;
    for (const hidden of ['"deck":', '"bag":', '"retiring":', '"tripleUsed":', p.token, secret]) expect(wire).not.toContain(hidden);
    for (let i = 0; i < 20; i++) {
      const before = v.info!, input = chooseAutoAction(before), command = { type: "ACT", input };
      const packet = { ...p, version: v.version, command };
      v = ok(await ack(h, E.act, packet)).snapshot!;
      const placed = input.wildlifeAt && v.info!.players[0].board.find(c => c.q === input.wildlifeAt!.q && c.r === input.wildlifeAt!.r);
      expect(v.lastPlacement).toEqual({
        match: v.match, turn: i + 1, seatId: p.playerId, tileId: before.market[input.tileIndex].tile.id,
        tileIndex: input.tileIndex, tokenIndex: input.tokenIndex, animal: before.market[input.tokenIndex].animal,
        position: { q: input.q, r: input.r }, rotation: input.rotation, wildlifeAt: input.wildlifeAt,
        earnedNature: !!(placed && placed.tile.keystone),
      });
      if (i === 0) {
        const again = await ack(h, E.act, packet);
        expect(again.ok).toBe(false); expect(again.snapshot?.version).toBe(v.version);
        expect(again.snapshot?.lastPlacement).toEqual(v.lastPlacement);
        const invalid = await ack(h, E.act, { ...p, version: v.version, command });
        expect(invalid.ok).toBe(false); expect(invalid.snapshot?.lastPlacement).toEqual(v.lastPlacement);
        expect(ok(await ack(observer, E.join, { code: p.code })).snapshot!.lastPlacement).toEqual(v.lastPlacement);
        expect(v.info!.players[0].board.length).toBe(4);
      }
    }
    expect(v.phase).toBe("finished"); expect(v.info?.players[0].turns).toBe(20);
    expect(v.info?.winners).toEqual([p.playerId]); expect(v.ranking).toEqual([0]); expect(v.info?.results?.[0].total).toBeGreaterThan(0);
    v = ok(await act(h, p, { type: "REMATCH" })).snapshot!;
    expect(v.phase).toBe("waiting"); expect(v.lastPlacement).toBeUndefined(); expect(v.seats.map(s => s.id)).toEqual([p.playerId]); expect(v.config.cards).toEqual({ bear: "B", salmon: "C", elk: "A", hawk: "A", fox: "A" });
    v = ok(await act(h, p, { type: "START", options: { mode: "family", familyMajority: false } })).snapshot!;
    expect(v.match).toBe(2); expect(v.info?.familyMajority).toBe(false); expect(v.lastPlacement).toBeUndefined();
  });

  it("一至四席范围、机器人能让位、候场转主/移离线/解散", async () => {
    const { ca, dial } = await lab(), h = await dial(), g = await dial();
    const p = await create(h); for (let i = 0; i < 3; i++) ok(await act(h, p, { type: "ADD_BOT" }));
    expect((await act(h, p, { type: "ADD_BOT" })).ok).toBe(false);
    const gp = await claim(g, p.code, "海狸");
    let v = await view(h, p);
    expect(v.seats).toHaveLength(4); expect(v.seats.map(s => !!s.bot)).toEqual([false, false, true, true]);
    expect((await act(g, gp, { type: "REMOVE_BOT", playerId: v.seats[3].id })).ok).toBe(false);
    ok(await act(h, p, { type: "REMOVE_BOT", playerId: v.seats[3].id }));
    ok(await act(h, p, { type: "TRANSFER", playerId: gp.playerId }));
    expect((await ack(h, "room:dissolve:ca", { code: p.code, version: (await view(h, p)).version })).ok).toBe(false);
    h.disconnect(); await until(() => !ca.rooms.get(p.code)!.online(p.playerId));
    v = ok(await act(g, gp, { type: "KICK_OFFLINE", playerId: p.playerId })).snapshot!;
    expect(v.seats.map(x => x.id)).not.toContain(p.playerId);
    ok(await ack(g, "room:dissolve:ca", { code: p.code, version: v.version }));
    expect(ca.findOrdinary(p.code)).toBe(false);
  });

  it("断线90秒只代完整一回合，重连取消倒计时，多标签不误判，全员离线暂停", async () => {
    const { ca, dial, clock } = await lab(), a = await dial(), b = await dial();
    const pa = await create(a), pb = await claim(b, pa.code, "云雀");
    const v = ok(await act(a, pa, { type: "START", options: { mode: "family" } })).snapshot!;
    const [active, other, mine, theirs] = v.info?.activeSeatId === pa.playerId ? [a, b, pa, pb] as const : [b, a, pb, pa] as const;
    const room = ca.rooms.get(pa.code)!;
    const tab = await dial(); await view(tab, mine); active.disconnect();
    await until(() => room.connections.get(mine.playerId)?.size === 1); expect(room.view().deadline).toBeNull();
    tab.disconnect(); await until(() => !room.online(mine.playerId));
    const deadline = room.view().deadline!; expect(deadline).toBe(clock.now + CA_OFFLINE_MS);
    clock.now = deadline - 1; ca.tick(); expect(room.info!.activeSeatId).toBe(mine.playerId);
    const back = await dial(); expect((await view(back, mine)).me).toBe(v.seats.findIndex(s => s.id === mine.playerId));
    clock.now += CA_OFFLINE_MS * 2; ca.tick(); expect(room.view().deadline).toBeNull(); expect(room.info!.turn).toBe(1);
    back.disconnect(); await until(() => !room.online(mine.playerId));
    other.disconnect(); await until(() => !room.online(theirs.playerId)); clock.now += CA_OFFLINE_MS * 3; ca.tick();
    expect(room.info!.turn).toBe(1); expect(room.view().deadline).toBeNull();
    const watcher = await dial(); await view(watcher, theirs);
    const fresh = room.view().deadline!; expect(fresh).toBe(clock.now + CA_OFFLINE_MS);
    clock.now = fresh; ca.tick(); expect(room.info!.activeSeatId).toBe(theirs.playerId);
    expect(room.info!.players.find(s => s.seatId === mine.playerId)?.turns).toBe(1); expect(room.view().systemMove?.source).toBe("timeout");
    ca.tick(); expect(room.info!.turn).toBe(2);
    const rejoined = await dial(); expect((await view(rejoined, mine)).seats).toHaveLength(2);
  });

  it("同名提示不会自动顶座；离线后明确提出并获房主确认才轮换凭证", async () => {
    const { ca, dial } = await lab(), a = await dial(), b = await dial();
    const pa = await create(a), pb = await claim(b, pa.code, "山雀");
    const next = await dial(); ok(await ack(next, E.join, { code: pa.code }));
    const duplicate = ok(await ack(next, E.claim, { code: pa.code, name: "山雀" }));
    expect(duplicate.nameTaken).toBe("山雀"); expect(duplicate.token).toBeUndefined();
    b.disconnect(); await until(() => !ca.rooms.get(pa.code)!.online(pb.playerId));
    const offer = new Promise<{ id: string }>(r => a.once("seat:reclaim-offer", r));
    const result = new Promise<{ token?: string }>(r => next.once("seat:reclaim-result", r));
    expect(ok(await ack(next, E.claim, { code: pa.code, name: "山雀", reclaim: true })).pending).toBe(true);
    ok(await ack(a, "seat:reclaim-decide:ca", { code: pa.code, id: (await offer).id, allow: true }));
    const renewed = (await result).token!;
    expect(renewed).toBeTruthy(); expect(renewed).not.toBe(pb.token); expect(ca.locate(pa.code, pb.token)).toBe(false);
    const v = await view(next, { ...pb, token: renewed });
    expect(v.seats[v.me].id).toBe(pb.playerId); expect(v.seats).toHaveLength(2);
  });

  it("已满先回收老旧空候场，不提前丢局中离线房；重启原凭证恢复、暗堆不重抽", async () => {
    const first = await lab({ max: 2 }), a = await first.dial(), b = await first.dial();
    const p = await create(a), old = await create(b);
    const started = ok(await act(a, p, { type: "START", options: { mode: "family" } })).snapshot!;
    const firstMove = ok(await act(a, p, { type: "ACT", input: chooseAutoAction(started.info!) })).snapshot!;
    a.disconnect(); b.disconnect(); await until(() => !first.ca.rooms.get(p.code)!.online(p.playerId) && !first.ca.rooms.get(old.code)!.online(old.playerId));
    first.clock.now += 11 * 60_000; const c = await first.dial(); await create(c);
    expect(first.ca.rooms.has(p.code)).toBe(true); expect(first.ca.rooms.has(old.code)).toBe(false);
    const secret = first.ca.rooms.get(p.code)!.file.state!.deck;
    await first.shut();
    const second = await lab({ root: first.root }), back = await second.dial();
    const v = await view(back, p);
    expect(v.info).toEqual(firstMove.info); expect(v.lastPlacement).toEqual(firstMove.lastPlacement);
    expect(second.ca.rooms.get(p.code)!.file.state!.deck).toEqual(secret); expect(v.me).toBe(0);
    expect((await act(back, p, { type: "ACT", input: chooseAutoAction(v.info!) })).ok).toBe(true);
    const corrupted = structuredClone(second.ca.rooms.get(p.code)!.file); corrupted.state!.bag.pop();
    await second.shut();
    writeFileSync(join(first.root, "ca", p.code + ".json"), JSON.stringify(corrupted));
    const third = await lab({ root: first.root });
    expect(third.ca.rooms.has(p.code)).toBe(false);
  });

  it("无已核实组件时拒绝标准和家庭模式，不能从客户端指定牌堆", async () => {
    const { dial } = await lab({ catalog: null }), h = await dial(), p = await create(h);
    const v = await view(h, p); expect(v.readyToDeal).toBe(false); expect(v.startGate?.ready).toBe(false);
    for (const mode of ["standard", "family"] as const) {
      const res = await act(h, p, { type: "START", options: { mode } });
      expect(res.ok).toBe(false); expect(res.error).toContain("CHECK_REQUIRED"); expect(res.snapshot?.phase).toBe("waiting");
    }
  });

  it("结构不全的组件清单也不让客户端误以为能开始", async () => {
    const { dial } = await lab({ catalog: { tiles: [], starters: [] } }), h = await dial(), p = await create(h);
    const out = await view(h, p);
    expect(out.readyToDeal).toBe(false); expect(out.catalogNotice).toContain("CHECK_REQUIRED");
  });

  it("保存失败时不提交半个动作或改变已有状态", async () => {
    const { ca, dial, clock } = await lab(), a = await dial(), p = await create(a);
    ok(await act(a, p, { type: "START", options: { mode: "standard" } }));
    const file = structuredClone(ca.rooms.get(p.code)!.file);
    const room = new CaRoom(file, () => { throw Error("测试保存失败"); }, BASE_CATALOG, () => clock.now);
    room.presence(p.playerId, "test", true);
    const before = structuredClone(room.file);
    expect(() => room.act(room.me(p.token)!, before.version, { type: "ACT", input: chooseAutoAction(room.info!) })).toThrow("测试保存失败");
    expect(room.file).toEqual(before); expect(room.view(p.token).lastPlacement).toBeUndefined();
  });

  it("上一手如实区分跨组支出和原生板块奖励，之后换动物不会重写回执", async () => {
    const { ca, dial, clock } = await lab(), a = await dial(), p = await create(a);
    const f = structuredClone(ca.rooms.get(p.code)!.file);
    let seed = 1; // Test-local state, never client-controllable.
    const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    let s = createGame([p.playerId], f.config, BASE_CATALOG, rand);
    const findAnchor = () => s.players[0].board.find(c => c.tile.keystone)!;
    let tokenIndex = s.market.findIndex(m => m.animal === findAnchor().tile.allows[0]);
    for (let attempt = 0; tokenIndex < 0 && attempt < 20; attempt++) {
      s = createGame([p.playerId], f.config, BASE_CATALOG, rand);
      tokenIndex = s.market.findIndex(m => m.animal === findAnchor().tile.allows[0]);
    }
    expect(tokenIndex).toBeGreaterThanOrEqual(0);
    s.players[0].nature = 1; f.state = s; f.match = 1;
    const room = new CaRoom(f, () => {}, BASE_CATALOG, () => clock.now), anchor = findAnchor();
    room.presence(p.playerId, "test", true);
    room.act(room.me(p.token)!, f.version, { type: "ACT", input: {
      ...chooseAutoAction(room.info!), tileIndex: (tokenIndex + 1) % 4, tokenIndex, wildlifeAt: { q: anchor.q, r: anchor.r },
    } });
    const played = room.view(p.token);
    expect(played.info!.players[0].nature).toBe(1);
    expect(played.lastPlacement).toMatchObject({ earnedNature: true, tokenIndex, animal: s.market[tokenIndex].animal });
    room.act(room.me(p.token)!, played.version, { type: "ACT", input: { type: "refresh", indices: [0] } });
    expect(room.view(p.token).lastPlacement).toEqual(played.lastPlacement);
  });
});

describe("卡斯卡迪亚 · 父派对 / 子桌", () => {
  it("真实派对候场、受控入座、两真人一人机60步、稳定积分席次与再开", async () => {
    const { ca, adapter, clock, dial } = await lab(), h = await dial(), g = await dial();
    const p = ok(await ack<PAck>(h, "party:create", { name: "松果" }));
    const next = new Promise<Seat>(r => h.once("party:enter", r));
    ok(await ack(h, "party:start", { code: p.code, token: p.token, game: "ca", addBots: false }));
    const ph = await next;
    const invited = ok(await ack(g, E.join, { code: ph.code })); expect(invited.parent).toBe(p.code); expect(invited.snapshot).toBeUndefined();
    const pg = ok(await ack<PAck>(g, "party:join", { code: p.code, name: "杉果" }));
    const gs = pg.enter!; expect(gs.code).toBe(ph.code); await view(g, gs); await view(h, ph);
    ok(await act(h, ph, { type: "ADD_BOT" }));
    let v = ok(await act(h, ph, { type: "START", options: { mode: "family", familyMajority: false } })).snapshot!;
    expect(v.seats).toHaveLength(3);
    const room = ca.rooms.get(ph.code)!;
    for (let i = 0; i < 60; i++) {
      const active = v.seats[v.turn!];
      if (active.bot) {
        const turn = v.info!.turn; clock.now += CA_BOT_MS + 1; ca.tick(); v = await view(h, ph);
        expect(v.lastPlacement).toMatchObject({ seatId: active.id, turn });
      }
      else { const [socket, who] = active.id === ph.playerId ? [h, ph] as const : [g, gs] as const;
        v = ok(await ack(socket, E.act, { ...who, version: v.version, command: { type: "ACT", input: chooseAutoAction(v.info!) } })).snapshot!;
      }
    }
    expect(v.phase).toBe("finished"); expect(v.info?.players.map(s => s.turns)).toEqual([20, 20, 20]);
    expect(adapter.result(ph.code)?.ranking.sort()).toEqual([0, 1]);
    expect(room.partyResult()?.points[2]).toBe(0);
    // Independent terminal fixture: nature decides ties in total; an exact tie shares both win and party credit.
    const tied = structuredClone(room.file);
    tied.state!.results!.forEach(s => { s.total = 65; s.nature = 2; });
    tied.state!.winners = winningSeats(tied.state!.results!);
    const equal = new CaRoom(tied, () => {}, BASE_CATALOG, () => clock.now);
    expect(equal.info!.winners).toHaveLength(3); expect(equal.partyResult()?.points).toEqual([2, 2, 0]);
    const tieBreak = structuredClone(tied);
    tieBreak.state!.results!.find(s => s.seatId === gs.playerId)!.nature = 3;
    tieBreak.state!.winners = winningSeats(tieBreak.state!.results!);
    const winner = new CaRoom(tieBreak, () => {}, BASE_CATALOG, () => clock.now);
    expect(winner.info!.winners).toEqual([gs.playerId]); expect(winner.partyResult()?.points).toEqual([1, 2, 0]);
    const enteredAgain = new Promise<Seat>(r => h.once("party:enter", r));
    ok(await ack(h, "party:again", { code: p.code, token: p.token }));
    const second = await enteredAgain;
    expect(second.code).not.toBe(ph.code); const re = await view(h, second);
    expect(re.party && re.phase === "waiting").toBe(true); expect(re.config).toEqual(v.config); expect(re.seats.filter(s => s.bot)).toHaveLength(1);
    expect((await ack(g, E.join, gs)).ok).toBe(false);
    expect(adapter.join!(second.code, "候补")).toBeNull();
  });

  it("派对候场退出同步移除子桌并归还席位；不会留一个无法开始的离线玩家", async () => {
    const { ca, dial } = await lab(), h = await dial(), g = await dial();
    const p = ok(await ack<PAck>(h, "party:create", { name: "青山" }));
    const guest = ok(await ack<PAck>(g, "party:join", { code: p.code, name: "白云" }));
    const child = new Promise<Seat>(r => h.once("party:enter", r)), guestChild = new Promise<Seat>(r => g.once("party:enter", r));
    ok(await ack(h, "party:start", { code: p.code, token: p.token, game: "ca" }));
    const ph = await child, pg = await guestChild;
    await view(h, ph); await view(g, pg);
    ok(await ack(g, "party:leave", { code: p.code, token: guest.token }));
    const state = await view(h, ph);
    expect(state.seats.map(s => s.id)).toEqual([ph.playerId]); expect(state.startGate?.ready).toBe(true);
    expect(ca.rooms.get(ph.code)!.me(pg.token)).toBeUndefined();
    ok(await act(h, ph, { type: "START", options: { mode: "standard" } }));
  });
});

describe("卡斯卡迪亚 · 挂机投票与保座托管（本站规则）", () => {
  it("普通房只直托管真正离线满90秒的人；原凭证看得到托管，不能出手直到本人收回", async () => {
    const { ca, dial, clock } = await lab(), a = await dial(), b = await dial();
    const host = await create(a, "长松"), guest = await claim(b, host.code, "赤狐");
    const room = ca.rooms.get(host.code)!;
    let v = ok(await act(a, host, { type: "START" })).snapshot!;
    // Make the host active so the 90s ordinary single-turn fallback cannot mask takeover before the next turn.
    if (v.info!.activeSeatId !== host.playerId) v = ok(await act(b, guest, { type: "ACT", input: chooseAutoAction(v.info!) })).snapshot!;
    const mark = (playerId: string): CaCommand => ({ type: "TAKEOVER", playerId });
    expect((await act(a, host, mark(guest.playerId))).ok).toBe(false);
    expect((await act(b, guest, mark(host.playerId))).ok).toBe(false);
    b.disconnect(); await until(() => !room.online(guest.playerId));
    const eligible = room.view(host.token).seats.find(s => s.id === guest.playerId)!;
    expect(eligible.takeoverKind).toBe("offline"); expect(eligible.takeoverEligibleAt).toBe(clock.now + CA_OFFLINE_MS);
    clock.now += CA_OFFLINE_MS - 1; expect((await act(a, host, mark(guest.playerId))).ok).toBe(false);
    clock.now++;
    const oldBoards = room.info!.players, ids = room.file.players.map(p => p.id);
    v = ok(await act(a, host, mark(guest.playerId))).snapshot!;
    expect(v.takeoverNotice).toMatchObject({ kind: "managed", targetId: guest.playerId, by: host.playerId });
    expect(room.info!.players).toEqual(oldBoards); expect(room.file.players.map(p => p.id)).toEqual(ids);
    expect(v.seats[1]).toMatchObject({ id: guest.playerId, managed: true, online: false }); expect(v.seats[1].bot).toBeUndefined();
    const back = await dial(); v = await view(back, guest);
    expect(v.me).toBe(1); expect(v.seats[1].managed).toBe(true); expect(v.seats[1].online).toBe(true);
    expect((await act(back, guest, { type: "ACT", input: chooseAutoAction(v.info!) })).error).toContain("先收回");
    expect((await act(a, host, { type: "RESUME_CONTROL" })).ok).toBe(false);
    v = ok(await act(a, host, { type: "ACT", input: chooseAutoAction(v.info!) })).snapshot!;
    expect(v.info!.activeSeatId).toBe(guest.playerId); expect(v.deadline).toBe(clock.now + CA_BOT_MS);
    clock.now += CA_BOT_MS; ca.tick(); v = await view(back, guest);
    expect(v.systemMove).toEqual({ seat: 1, source: "managed" });
    expect(v.lastPlacement?.seatId).toBe(guest.playerId);
    const acted = v.info!.players.find(p => p.seatId === guest.playerId)!.turns;
    v = ok(await act(back, guest, { type: "RESUME_CONTROL" })).snapshot!;
    expect(v.takeoverNotice?.kind).toBe("resumed"); expect(v.seats[1].managed).toBeUndefined();
    expect(v.info!.players.find(p => p.seatId === guest.playerId)?.turns).toBe(acted);
    v = ok(await act(a, host, { type: "ACT", input: chooseAutoAction(v.info!) })).snapshot!;
    expect(v.deadline).toBeNull(); expect(v.info?.activeSeatId).toBe(guest.playerId);
    ok(await act(back, guest, { type: "ACT", input: chooseAutoAction(v.info!) }));
  });

  it("在线非当前座位不能被投；当前在线90秒不自动代走，过半仍等20秒，本人可保留或作出有效操作", async () => {
    const { ca, dial, clock } = await lab(), a = await dial(), b = await dial();
    const host = await create(a, "原野"), guest = await claim(b, host.code, "鹰峰"), room = ca.rooms.get(host.code)!;
    let v = ok(await act(a, host, { type: "START" })).snapshot!;
    if (v.info!.activeSeatId !== guest.playerId) v = ok(await act(a, host, { type: "ACT", input: chooseAutoAction(v.info!) })).snapshot!;
    const proposal = { type: "VOTE_KICK", playerId: guest.playerId } as const;
    clock.now += CA_OFFLINE_MS - 1; ca.tick();
    expect((await act(a, host, proposal)).ok).toBe(false);
    clock.now++; ca.tick();
    expect(room.info!.turn).toBe(v.info!.turn); expect(room.view().deadline).toBeNull();
    expect((await act(b, guest, { type: "VOTE_KICK", playerId: host.playerId })).ok).toBe(false);
    expect((await act(a, host, { type: "TAKEOVER", playerId: guest.playerId })).error).toContain("在线玩家只能");
    v = ok(await act(a, host, proposal)).snapshot!;
    expect(v.vote).toMatchObject({ by: host.playerId, targetMode: "idle", targetId: guest.playerId,
      need: 1, yes: [host.playerId], respondUntil: clock.now + CA_ONLINE_REPLY_MS });
    const observe = await dial(), publicView = ok(await ack(observe, E.join, { code: host.code })).snapshot!;
    expect(publicView.vote).toBeUndefined(); expect(publicView.takeoverNotice).toBeUndefined(); expect(publicView.seats[1].takeoverEligibleAt).toBeUndefined();
    expect((await view(b, guest)).vote?.id).toBe(v.vote?.id);
    clock.now += CA_ONLINE_REPLY_MS - 1; ca.tick(); expect(room.file.players[1].managed).toBeUndefined();
    v = ok(await act(b, guest, { type: "RESUME_CONTROL" })).snapshot!;
    expect(v.vote).toBeUndefined(); expect(v.takeoverNotice?.kind).toBe("kept-control"); expect(v.deadline).toBeNull();
    expect((await act(a, host, proposal)).ok).toBe(false); // The online target receives a new full grace period.
    clock.now += CA_OFFLINE_MS;
    ok(await act(a, host, proposal));
    v = ok(await act(b, guest, { type: "ACT", input: chooseAutoAction(room.info!) })).snapshot!;
    expect(v.vote).toBeUndefined(); expect(v.takeoverNotice?.kind).toBe("kept-control");
    expect(v.info!.activeSeatId).toBe(host.playerId);

    v = ok(await act(a, host, { type: "ACT", input: chooseAutoAction(v.info!) })).snapshot!;
    clock.now += CA_OFFLINE_MS + 60_000; ca.tick();
    expect(room.info!.turn).toBe(v.info!.turn); expect(room.file.players[1].managed).toBeUndefined();
    v = ok(await act(a, host, proposal)).snapshot!;
    clock.now = v.vote!.respondUntil!; ca.tick();
    expect(room.file.players[1].managed).toBe(true); expect(room.info!.turn).toBe(v.info!.turn);
    expect(room.view().deadline).toBe(clock.now + CA_BOT_MS);
    clock.now += CA_BOT_MS; ca.tick(); expect(room.view().systemMove?.source).toBe("managed");
    ok(await act(b, guest, { type: "RESUME_CONTROL" }));
  });

  it("投票可表态、改票或由发起者撤销；只认当前编号，本人回座或60秒过期均取消离线提案", async () => {
    const { ca, dial, clock } = await lab(), a = await dial(), b = await dial(), c = await dial(), d = await dial();
    const host = await create(a, "海岸"), target = await claim(b, host.code, "海湾"), other = await claim(c, host.code, "溪岸"), fourth = await claim(d, host.code, "湖岸");
    const room = ca.rooms.get(host.code)!;
    ok(await act(a, host, { type: "START" }));
    b.disconnect(); await until(() => !room.online(target.playerId)); clock.now += CA_OFFLINE_MS; ca.tick();
    const ask = { type: "VOTE_KICK", playerId: target.playerId } as const;
    let v = ok(await act(a, host, ask)).snapshot!, id = v.vote!.id;
    expect(v.vote).toMatchObject({ need: 2, yes: [host.playerId], no: [], targetMode: "offline", expiresAt: clock.now + CA_VOTE_MS });
    expect((await act(c, other, { ...ask, voteId: id + 1 })).ok).toBe(false);
    v = ok(await act(c, other, { type: "VOTE_NO", playerId: target.playerId, voteId: id })).snapshot!;
    expect(v.vote?.no).toEqual([other.playerId]); expect(v.vote?.yes).toEqual([host.playerId]);
    expect((await act(d, fourth, { type: "CANCEL_VOTE", playerId: target.playerId, voteId: id })).ok).toBe(false);
    v = ok(await act(a, host, { type: "CANCEL_VOTE", playerId: target.playerId, voteId: id })).snapshot!;
    expect(v.vote).toBeUndefined(); expect(v.takeoverNotice?.kind).toBe("vote-cancelled");
    v = ok(await act(a, host, ask)).snapshot!; id = v.vote!.id;
    const returning = await dial(); v = await view(returning, target);
    expect(v.seats[v.me].managed).toBeUndefined(); expect(v.vote).toBeUndefined(); expect(v.takeoverNotice?.kind).toBe("target-returned");
    expect((await act(c, other, { ...ask, voteId: id })).ok).toBe(false);
    returning.disconnect(); await until(() => !room.online(target.playerId)); clock.now += CA_OFFLINE_MS; ca.tick();
    v = ok(await act(a, host, ask)).snapshot!; id = v.vote!.id;
    clock.now += CA_VOTE_MS; ca.tick();
    expect(room.view(host.token).takeoverNotice?.kind).toBe("vote-expired");
    expect((await act(c, other, { ...ask, voteId: id })).ok).toBe(false);
    v = ok(await act(a, host, ask)).snapshot!; id = v.vote!.id;
    ok(await act(c, other, { type: "VOTE_NO", playerId: target.playerId, voteId: id }));
    v = ok(await act(c, other, { ...ask, voteId: id })).snapshot!;
    expect(v.seats[1].managed).toBe(true); expect(v.vote).toBeUndefined(); expect(v.takeoverNotice?.by).toBe(other.playerId);
  });

  it("托管保留原凭证但不授予冒名者；经原站房主审批换设备后，旧凭证已失效，新凭证仍需收回操作", async () => {
    const { ca, dial, clock } = await lab(), a = await dial(), b = await dial();
    const host = await create(a, "岸杉"), guest = await claim(b, host.code, "湿地");
    const room = ca.rooms.get(host.code)!;
    ok(await act(a, host, { type: "START" }));
    b.disconnect(); await until(() => !room.online(guest.playerId)); clock.now += CA_OFFLINE_MS; ca.tick();
    ok(await act(a, host, { type: "TAKEOVER", playerId: guest.playerId }));
    const stranger = await dial(); ok(await ack(stranger, E.join, { code: host.code }));
    expect((await ack(stranger, E.claim, { code: host.code, name: "湿地" })).token).toBeUndefined();
    const offer = new Promise<{ id: string }>(r => a.once("seat:reclaim-offer", r));
    const result = new Promise<{ token?: string }>(r => stranger.once("seat:reclaim-result", r));
    expect(ok(await ack(stranger, E.claim, { code: host.code, name: "湿地", reclaim: true })).pending).toBe(true);
    ok(await ack(a, "seat:reclaim-decide:ca", { code: host.code, id: (await offer).id, allow: true }));
    const token = (await result).token!; expect(token).not.toBe(guest.token);
    expect((await ack(await dial(), E.join, guest)).error).toContain("凭证已失效");
    const regained = { ...guest, token }, v = await view(stranger, regained);
    expect(v.seats[v.me]).toMatchObject({ id: guest.playerId, managed: true });
    ok(await act(stranger, regained, { type: "RESUME_CONTROL" }));
    expect(room.file.players[1].managed).toBeUndefined();
  });

  it("派对子桌不能直托管；投票通过后人机继续、原人席获结算积分、再次分座给原成员", async () => {
    const { ca, adapter, clock, dial } = await lab(), h = await dial(), g = await dial();
    const parent = ok(await ack<PAck>(h, "party:create", { name: "楠木" }));
    const pg = ok(await ack<PAck>(g, "party:join", { code: parent.code, name: "枞杉" }));
    const hostEnter = new Promise<Seat>(r => h.once("party:enter", r)), guestEnter = new Promise<Seat>(r => g.once("party:enter", r));
    ok(await ack(h, "party:start", { code: parent.code, token: parent.token, game: "ca" }));
    const host = await hostEnter, guest = await guestEnter;
    await view(h, host); await view(g, guest);
    let v = ok(await act(h, host, { type: "START", options: { mode: "family" } })).snapshot!;
    const room = ca.rooms.get(host.code)!;
    expect(v.seats).toHaveLength(2);
    g.disconnect(); await until(() => !room.online(guest.playerId)); clock.now += CA_OFFLINE_MS; ca.tick();
    expect((await act(h, host, { type: "TAKEOVER", playerId: guest.playerId })).error).toContain("派对子桌请投票");
    v = ok(await act(h, host, { type: "VOTE_KICK", playerId: guest.playerId })).snapshot!;
    expect(v.seats[1].managed).toBe(true);
    const resume = await dial(), joined = ok(await ack<PAck>(resume, "party:join", { code: parent.code, token: pg.token }));
    expect(joined.enter?.playerId).toBe(guest.playerId);
    v = await view(resume, guest); expect(v.me).toBe(1); expect(v.seats[v.me].managed).toBe(true);
    for (let rest = 40; v.phase !== "finished" && rest > 0; rest--) {
      if (v.info!.activeSeatId === host.playerId) v = ok(await act(h, host, { type: "ACT", input: chooseAutoAction(v.info!) })).snapshot!;
      else { clock.now += CA_BOT_MS; ca.tick(); v = await view(h, host); }
    }
    expect(v.phase).toBe("finished");
    expect(v.info!.players.map(p => p.turns)).toEqual([20, 20]);
    expect(v.info!.results?.map(s => s.seatId)).toEqual(room.file.players.map(p => p.id));
    expect(adapter.result(host.code)?.ranking.sort()).toEqual([0, 1]);
    expect(adapter.result(host.code)?.points?.[1]).toBeGreaterThan(0);
    const next = new Promise<Seat>(r => resume.once("party:enter", r));
    ok(await ack(h, "party:again", { code: parent.code, token: parent.token }));
    const nextSeat = await next, after = await view(resume, nextSeat);
    expect(nextSeat.code).not.toBe(guest.code); expect(nextSeat.token).not.toBe(guest.token);
    expect(after.seats[after.me].managed).toBeUndefined(); expect(after.seats[after.me].name).toBe("枞杉");
    expect((await ack(resume, E.join, guest)).ok).toBe(false);
  });
});
