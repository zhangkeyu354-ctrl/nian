// Local Socket.IO protocol checks against the real base-game engine/catalog. No public server, production fixtures or seeded client knobs.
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
import { LANDMARK_CARDS } from "../../../packages/shared/src/ca/landmark-cards.ts";
import { LANDMARK_EXPANSION_CATALOG } from "../../../packages/shared/src/ca/landmark-catalog.ts";
import type { LandmarkExpansionCatalog } from "../../../packages/shared/src/ca/landmark-types.ts";
import { HABITATS, chooseAutoAction, chooseCaAutoAction, chooseCaQuickAutoAction, createGame, winningSeats, type CaConfig, type Catalog } from "../../../packages/shared/src/ca/engine.ts";
import { attachCascadia, CaRoom, CA_BOT_MS } from "../src/ca-rooms.ts";
import { caParty } from "../src/party-adapters/ca.ts";
import { attachParty } from "../src/party.ts";
import { attachSplendorDuel } from "../src/sd-rooms.ts";
import { splendorDuelParty } from "../src/party-adapters/sd.ts";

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
async function lab(options: { max?: number; catalog?: Catalog | null; root?: string; wildlife?: boolean;
  expansion?: LandmarkExpansionCatalog; includeDuel?: boolean } = {}) {
  const root = options.root ?? mkdtempSync(join(tmpdir(), "ca-local-tests-"));
  const http = createServer(), io = new Server(http);
  const sockets: Socket[] = [], clock = { now: 10_000_000 };
  const ca = attachCascadia(io, join(root, "ca"), { maxRooms: options.max ?? 20, idleMs: 25 * 60_000, clock: () => clock.now,
    allowExpansionWildlife: options.wildlife,
    parentFor: child => [...party.rooms.values()].find(r => r.status.type === "IN_GAME" && r.status.code === child && r.status.game === "ca")?.code,
  }, options.catalog === undefined ? BASE_CATALOG : options.catalog, options.expansion);
  const adapter = caParty(ca);
  const duel = options.includeDuel ? attachSplendorDuel(io, join(root, "sd"), { maxRooms: 8, idleMs: 60_000 }) : null;
  const party = attachParty(io, join(root, "party"), [adapter, ...(duel ? [splendorDuelParty(duel)] : [])]);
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
  return { root, ca, party, adapter, duel, clock, dial, shut };
}
const create = async (s: Socket, name = "青杉", requestId = randomBytes(24).toString("hex")) =>
  seat(await ack(s, E.create, { name, requestId }));
const claim = async (s: Socket, code: string, name: string) => {
  ok(await ack(s, E.join, { code })); return seat(await ack(s, E.claim, { code, name }));
};
const view = async (s: Socket, p: Seat) => ok(await ack(s, E.join, p)).snapshot!;
const act = async (s: Socket, p: Seat, command: CaCommand) => {
  const v = await view(s, p); return ack(s, E.act, { ...p, version: v.version, match: v.match, command });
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

  it("中级玩法两真人候场→40手→两端同分→沿用原设置", async () => {
    const { dial } = await lab(), h = await dial(), g = await dial();
    const hp = await create(h), gp = await claim(g, hp.code, "雨后河岸");
    const options = { mode: "intermediate", familyMajority: false } as const;
    expect((await act(g, gp, { type: "SET_CONFIG", options })).ok).toBe(false);
    expect((await act(h, hp, { type: "SET_CONFIG", options: { ...options, expansionWildlife: true } })).ok).toBe(false);
    let v = ok(await act(h, hp, { type: "SET_CONFIG", options })).snapshot!;
    expect(v.config).toEqual(options);
    v = ok(await act(h, hp, { type: "START" })).snapshot!;
    expect(v.info?.mode).toBe("intermediate");
    for (let i = 0; i < 40; i++) {
      const info = v.info!, hostMoves = info.activeSeatId === hp.playerId;
      v = ok(await act(hostMoves ? h : g, hostMoves ? hp : gp, { type: "ACT", input: chooseAutoAction(info) })).snapshot!;
    }
    expect(v.phase).toBe("finished"); expect(v.info?.players.map(p => p.turns)).toEqual([20, 20]);
    const hv = await view(h, hp), gv = await view(g, gp);
    expect(hv.info?.results).toEqual(gv.info?.results);
    expect(hv.info!.results!.every(r => Object.values(r.majorities).every(n => n === 0))).toBe(true);
    v = ok(await act(h, hp, { type: "REMATCH" })).snapshot!;
    expect(v.phase).toBe("waiting"); expect(v.config).toEqual(options);
  });

  it("本体官方剧本双人走完，服务器锁实际卡面、保留挑战结果与复开选项", async () => {
    const { dial } = await lab(), h = await dial(), g = await dial();
    const hp = await create(h), gp = await claim(g, hp.code, "星河");
    expect((await act(h, hp, { type: "SET_CONFIG", options: { mode: "standard", scenarioId: "base-11" } })).ok).toBe(false);
    let v = ok(await act(h, hp, { type: "SET_CONFIG", options: { mode: "family", scenarioId: "base-7", cards: { hawk: "A" }, familyMajority: false } })).snapshot!;
    expect(v.config).toEqual({mode:"standard",scenarioId:"base-7",cards:{bear:"B",elk:"C",salmon:"C",hawk:"D",fox:"C"}});
    v = ok(await act(h, hp, { type: "START" })).snapshot!;
    expect(v.info?.scenarioId).toBe("base-7");
    expect(v.info?.familyMajority).toBe(true);
    for(let i=0;i<40;i++){
      const turn=v.info!,host=turn.activeSeatId===hp.playerId;
      v=ok(await act(host?h:g,host?hp:gp,{type:"ACT",input:chooseAutoAction(turn)})).snapshot!;
    }
    expect(v.phase).toBe("finished");
    const hv=await view(h,hp),gv=await view(g,gp);
    expect(hv.info?.scenarioResults).toEqual(gv.info?.scenarioResults);
    expect(hv.info?.scenarioResults).toHaveLength(2);
    for(const check of hv.info!.scenarioResults!){
      expect(check.checks).toHaveLength(2);
      expect(check.passed).toBe(check.checks.every(x=>x.met));
    }
    v=ok(await act(h,hp,{type:"REMATCH"})).snapshot!;
    expect(v.config.scenarioId).toBe("base-7");
  });

  it("普通房拒绝快速局与官方剧本同开，快速中级完整结算与再开", async () => {
    const { dial } = await lab(), h = await dial(), g = await dial();
    const hp = await create(h), gp = await claim(g, hp.code, "保护区伙伴");
    const options = { mode: "intermediate", quick: true, familyMajority: false } as const;
    const configured = ok(await act(h, hp, { type: "SET_CONFIG", options })).snapshot!;
    const mixed = { ...options, scenarioId: "base-7" } as const;
    for (const type of ["SET_CONFIG", "START"] as const) {
      const denied = await act(h, hp, { type, options: mixed });
      expect(denied.ok).toBe(false);
      expect(denied.error).toBe("快速局与官方剧本不能同开");
      expect(denied.snapshot).toMatchObject({ phase: "waiting", config: options, version: configured.version, match: 0 });
    }
    let v = ok(await act(h, hp, { type: "START" })).snapshot!;
    expect(v.info?.mode).toBe("intermediate");
    expect(v.info?.quick?.marketLimit).toBe(15);
    while (v.phase === "playing") {
      const actor = v.info!.activeSeatId === hp.playerId ? hp : gp, wire = actor === hp ? h : g;
      v = ok(await act(wire, actor, { type: "ACT", input: chooseCaAutoAction(v.info!) })).snapshot!;
      const bonus = chooseCaQuickAutoAction(v.info!, actor.playerId);
      if (bonus) v = ok(await act(wire, actor, { type: "ACT", input: bonus })).snapshot!;
    }
    expect(v.info?.players.map(p => [p.turns, p.board.length])).toEqual([[15, 23], [15, 23]]);
    expect(v.info!.results!.every(r => Object.values(r.majorities).every(n => n === 0))).toBe(true);
    expect(v.info?.scenarioResults).toBeUndefined();
    expect((await view(g, gp)).info?.results).toEqual(v.info?.results);
    const old = v;
    v = ok(await act(h, hp, { type: "REMATCH" })).snapshot!;
    expect(v).toMatchObject({ phase: "waiting", info: null, config: options, match: old.match });
    v = ok(await act(h, hp, { type: "START" })).snapshot!;
    expect(v.match).toBe(old.match + 1);
    expect(v.info?.mode).toBe("intermediate");
    expect(v.info?.quick?.seats.map(s => s.pairs.length)).toEqual([5, 5]);
    expect(v.info?.scenarioId).toBeUndefined();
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


describe("卡斯卡迪亚 · 官方扩展的服务器门禁与设局", () => {
  it("官方扩组件未接入时只禁扩展，恶意配置不能替换目录也不会静默开基础局", async () => {
    const { dial, ca } = await lab(), h = await dial(), p = await create(h);
    const initial = await view(h, p);
    expect(initial.readyToDeal).toBe(true); expect(initial.expansionReady).toBe(false);
    expect(initial.expansionWildlifeReady).toBe(false); expect(initial.expansionNotice).toContain("CHECK_REQUIRED");
    for (const options of [
      { mode: "standard", landmarks: true },
      { mode: "family", expansionTiles: true },
      { mode: "standard", expansionWildlife: true, cards: { bear: "E" } },
    ] as const) {
      const reply = await act(h, p, { type: "START", options });
      expect(reply.error).toContain("CHECK_REQUIRED"); expect(reply.snapshot?.version).toBe(initial.version);
      expect(reply.snapshot?.phase).toBe("waiting");
    }
    const forged = await ack(h, E.act, { ...p, version: initial.version, command: {
      type: "START", options: { mode: "standard", landmarks: true, expansionCatalog: { source: "自称官方" } },
    } });
    expect(forged.ok).toBe(false); expect(ca.rooms.get(p.code)!.file.state).toBeNull();
    expect((await act(h, p, { type: "START", options: { mode: "standard", cards: { hawk: "E" } } })).ok).toBe(false);
    const plain = ok(await act(h, p, { type: "START", options: { mode: "standard" } })).snapshot!;
    expect(plain.info?.landmarks).toBeUndefined();
    expect((await act(h, p, { type: "ACT", input: { type: "setup-keystone", tileIndex: 0, q: 0, r: -1, rotation: 0 } })).ok).toBe(false);
    expect((await view(h, p)).version).toBe(plain.version);
  });

  it("独立官方动物扩卡不用地标目录，派对真结算再开保留所选 E–G", async () => {
    const { dial, ca, clock } = await lab({ wildlife: true }), h = await dial();
    const parent = ok(await ack<PAck>(h, "party:create", { name: "探访者" }));
    const entered = new Promise<Seat>(r => h.once("party:enter", r));
    ok(await ack(h, "party:start", { code: parent.code, token: parent.token, game: "ca" }));
    const p = await entered;
    const cfg = { mode: "standard", expansionWildlife: true, cards: { bear: "E", elk: "F", salmon: "G" } } as const;
    let v = ok(await act(h, p, { type: "START", options: cfg })).snapshot!;
    expect(v.expansionWildlifeReady).toBe(true); expect(v.expansionReady).toBe(false);
    expect(v.info?.landmarks).toBeUndefined(); expect(v.info?.cards).toMatchObject(cfg.cards);
    for (let i = 0; i < 20; i++) v = ok(await act(h, p, { type: "ACT", input: chooseAutoAction(v.info!) })).snapshot!;
    expect(v.phase).toBe("finished"); expect(v.info?.results?.[0].total).toBeGreaterThan(0);
    const next = new Promise<Seat>(r => h.once("party:enter", r));
    ok(await ack(h, "party:again", { code: parent.code, token: parent.token }));
    const child = await next, lobby = await view(h, child);
    expect(child.code).not.toBe(p.code); expect(lobby.config).toEqual(v.config);
    expect(lobby.lastPlacement).toBeUndefined();
    v = ok(await act(h, child, { type: "START" })).snapshot!;
    expect(v.info?.cards).toMatchObject(cfg.cards);
    expect(ca.rooms.get(child.code)!.file.state!.bag).toHaveLength(96);
    ca.tick(clock.now); // No time pressure for a connected human, including with expansion scoring cards.
    expect(v.deadline).toBeNull();
  });

  it("反序最后一位人机的设局与首轮同座同号，仍各享自己的延时和一次提交", async () => {
    const { ca, dial, clock } = await lab(), h = await dial(), p = await create(h);
    ok(await act(h, p, { type: "ADD_BOT" }));
    const file = structuredClone(ca.rooms.get(p.code)!.file), bot = file.players[1].id;
    const all = file.players.map(s => s.id);
    // Scheduler-only fixture: use verified base tiles in memory, with a synthetic setup phase.
    // It is not a Landmarks catalog, cannot enter the Socket.IO room list, and is never written to disk.
    let seed = 74;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const state = createGame(all, file.config, BASE_CATALOG, random);
    for (const { tile, animal } of state.market) { state.deck.push(tile); state.bag.push(animal); }
    state.market = []; state.activeSeatId = p.playerId;
    const setupTiles = state.deck.filter(t => t.keystone).slice(0, 2);
    expect(setupTiles).toHaveLength(2);
    state.deck = state.deck.filter(t => !setupTiles.includes(t));
    state.landmarks = { firstSeatId: bot, setupTiles, offers: [], tokens: Object.fromEntries(HABITATS.map(h => [h, 5])) as Record<typeof HABITATS[number], number> };
    file.config.landmarks = true; file.config.expansionTiles = true; file.state = state; file.match = 1;
    const room = new CaRoom(file, () => {}, BASE_CATALOG, () => clock.now);
    room.presence(p.playerId, "test", true);
    const before = room.view(p.token), pick = chooseCaAutoAction(before.info!);
    expect(pick.type).toBe("setup-keystone");
    room.act(room.me(p.token)!, before.version, { type: "ACT", input: pick });
    expect(() => room.act(room.me(p.token)!, before.version, { type: "ACT", input: pick })).toThrow("桌面已更新");
    const waiting = room.view(p.token);
    expect(waiting.info?.activeSeatId).toBe(bot);
    expect(waiting.info?.turn).toBe(1); expect(waiting.info?.landmarks?.setupTiles?.length).toBe(1);
    expect(waiting.lastPlacement).toBeUndefined();
    expect(waiting.deadline).toBe(clock.now + CA_BOT_MS);
    clock.now = waiting.deadline!; expect(room.tick()).toBe(true);
    const regular = room.view(p.token);
    expect(regular.info?.activeSeatId).toBe(bot); expect(regular.info?.turn).toBe(1);
    expect(regular.info?.landmarks?.setupTiles).toBeNull(); expect(regular.info?.market).toHaveLength(4);
    expect(regular.lastPlacement).toBeUndefined(); expect(regular.deadline).toBe(clock.now + CA_BOT_MS);
    expect(room.tick()).toBe(false);
    clock.now += CA_BOT_MS; expect(room.tick()).toBe(true);
    expect(room.view(p.token).lastPlacement).toMatchObject({ turn: 1, seatId: bot });
  });
});


it("用显式 TEST-ONLY 库验地标派对设局断点重启、暗堆回座、真结算及原配置再开", async () => {
  // Shape-only tiles exercise network/disk lifecycles; these are NOT real expansion layouts.
  // Kept intentionally inside the test file; main.ts cannot load these test-only IDs.
  const copy = structuredClone(BASE_CATALOG);
  const keys = copy.tiles.filter(t => t.keystone).slice(0, 15);
  for (const t of keys.slice(0, 10)) t.edges = ["forest", "forest", "forest", "river", "river", "river"];
  const expansion: LandmarkExpansionCatalog = {
    tiles: [...keys, ...copy.tiles.filter(t => !t.keystone).slice(0, 30)].map(t => ({ ...t, id: "TEST-ONLY-" + t.id })),
    starters: copy.starters.map(s => ({ id: "TEST-ONLY-" + s.id,
      cells: s.cells.map(c => ({ ...c, tile: { ...c.tile, id: "TEST-ONLY-" + c.tile.id } })) })),
    cards: LANDMARK_CARDS,
  };
  const first = await lab({ expansion }), a = await first.dial(), b = await first.dial();
  const parent = ok(await ack<PAck>(a, "party:create", { name: "夏杉" }));
  const guest = ok(await ack<PAck>(b, "party:join", { code: parent.code, name: "秋鹤" }));
  const ah = new Promise<Seat>(r => a.once("party:enter", r)), bh = new Promise<Seat>(r => b.once("party:enter", r));
  ok(await ack(a, "party:start", { code: parent.code, token: parent.token, game: "ca" }));
  const p = await ah, q = await bh; await view(a, p); await view(b, q);
  let v = ok(await act(a, p, { type: "START", options: { mode: "family", landmarks: true } })).snapshot!;
  expect(v.expansionReady).toBe(true); expect(v.info?.market).toEqual([]);
  expect(v.info?.landmarks?.setupTiles?.length).toBe(2);
  const starter = v.info!.activeSeatId === p.playerId ? [a, p] as const : [b, q] as const;
  const stale = { ...starter[1], version: v.version, command: { type: "ACT", input: chooseCaAutoAction(v.info!) } };
  v = ok(await ack(starter[0], E.act, stale)).snapshot!;
  expect((await ack(starter[0], E.act, stale)).ok).toBe(false);
  expect(v.info?.landmarks?.setupTiles?.length).toBe(1);
  expect(v.info?.turn).toBe(1); expect(v.lastPlacement).toBeUndefined();
  const state = structuredClone(first.ca.rooms.get(p.code)!.file.state!);
  await first.shut();
  const closed = await lab({ root: first.root });
  expect(closed.ca.rooms.has(p.code)).toBe(false); // Refuse to recreate a Landmarks save without its trusted catalog.
  await closed.shut();
  const second = await lab({ root: first.root, expansion }), aa = await second.dial(), bb = await second.dial();
  expect(ok(await ack<PAck>(aa, "party:join", { code: parent.code, token: parent.token })).enter?.playerId).toBe(p.playerId);
  expect(ok(await ack<PAck>(bb, "party:join", { code: parent.code, token: guest.token })).enter?.playerId).toBe(q.playerId);
  const recovered = await view(aa, p); await view(bb, q);
  expect(recovered.info).toEqual(v.info); expect(second.ca.rooms.get(p.code)!.file.state).toEqual(state);
  for (const secret of ['"deck":', '"bag":', `"${state.deck[0].id}"`]) expect(JSON.stringify(recovered)).not.toContain(secret);
  const who = (id: string | null) => id === p.playerId ? [aa, p] as const : [bb, q] as const;
  const [ss, ps] = who(recovered.info!.activeSeatId);
  v = ok(await act(ss, ps, { type: "ACT", input: chooseCaAutoAction(recovered.info!) })).snapshot!;
  expect(v.info?.market.length).toBe(4); expect(v.info?.landmarks?.setupTiles).toBeNull();
  expect(v.info?.turn).toBe(1); expect(v.lastPlacement).toBeUndefined();
  for (let i = 0; i < 40; i++) {
    const [s, seat] = who(v.info!.activeSeatId), input = chooseCaAutoAction(v.info!);
    if (i === 0) {
      const denied = await ack(s, E.act, { ...seat, version: v.version, command: {
        type: "ACT", input: { ...input, landmarkCardId: "not-in-offers" },
      } });
      expect(denied.ok).toBe(false); expect(denied.snapshot?.version).toBe(v.version);
    }
    v = ok(await act(s, seat, { type: "ACT", input })).snapshot!;
  }
  expect(v.phase).toBe("finished"); expect(v.info?.players.map(x => x.turns)).toEqual([20, 20]);
  const replay = new Promise<Seat>(r => aa.once("party:enter", r));
  ok(await ack(aa, "party:again", { code: parent.code, token: parent.token }));
  const waiting = await view(aa, await replay);
  expect(waiting.config).toMatchObject({ mode: "family", landmarks: true, expansionTiles: true });
  expect(waiting.expansionReady).toBe(true);
});


describe("卡斯卡迪亚 · 已核对扩展组件的五六人联机", () => {
  it("普通房四席满后方由房主开扩展至六席，五人完整100手，原第五席可回且不可改回基础局", async () => {
    const { ca, dial } = await lab({ expansion: LANDMARK_EXPANSION_CATALOG });
    const sockets = await Promise.all(Array.from({ length: 6 }, () => dial())), h = sockets[0];
    const host = await create(h, "普通房主"), seats = [host];
    for (let i = 1; i < 4; i++) seats.push(await claim(sockets[i], host.code, "普通游客" + i));
    ok(await ack(sockets[4], E.join, { code: host.code }));
    expect((await ack(sockets[4], E.claim, { code: host.code, name: "第五位" })).error).toContain("满");
    expect((await act(sockets[1], seats[1], { type: "SET_CONFIG", options: { mode: "family", expansionTiles: true } })).ok).toBe(false);
    expect((await view(h, host)).seatLimit).toBe(4);
    let v = ok(await act(h, host, { type: "SET_CONFIG", options: { mode: "family", expansionTiles: true } })).snapshot!;
    expect(v.seatLimit).toBe(6);
    seats.push(seat(await ack(sockets[4], E.claim, { code: host.code, name: "第五位" })));
    v = await view(h, host);
    expect(v.seats).toHaveLength(5);
    const normal = { mode: "family" } as const;
    for (const type of ["SET_CONFIG", "START"] as const) {
      const denied = await act(h, host, { type, options: normal });
      expect(denied.ok).toBe(false); expect(denied.snapshot?.seats).toHaveLength(5); expect(denied.snapshot?.version).toBe(v.version);
    }
    v = ok(await act(h, host, { type: "START" })).snapshot!;
    expect(v.info?.mode).toBe("family"); expect(v.info?.expansionTiles).toBe(true);
    expect(v.info?.landmarks).toBeUndefined();
    const room = ca.rooms.get(host.code)!;
    expect(room.file.state!.deck.length + 4).toBe(103);
    expect(room.file.state!.bag.length + 4).toBe(135);
    sockets[4].disconnect(); await until(() => !room.online(seats[4].playerId));
    const again = await dial(); sockets[4] = again;
    const recovered = await view(again, seats[4]); expect(recovered.me).toBe(4);
    expect(recovered.seats[recovered.me].id).toBe(seats[4].playerId);
    ok(await ack(sockets[5], E.join, { code: host.code }));
    expect((await ack(sockets[5], E.claim, { code: host.code, name: "新来的" })).ok).toBe(false);
    for (let i = 0; i < 100; i++) {
      const index = seats.findIndex(s => s.playerId === v.info?.activeSeatId);
      expect(index).toBeGreaterThanOrEqual(0);
      v = ok(await act(sockets[index], seats[index], { type: "ACT", input: chooseCaAutoAction(v.info!) })).snapshot!;
    }
    expect(v.phase).toBe("finished"); expect(v.info?.players.map(p => p.turns)).toEqual([20, 20, 20, 20, 20]);
    v = ok(await act(h, host, { type: "REMATCH" })).snapshot!;
    expect(v.phase).toBe("waiting"); expect(v.seatLimit).toBe(6); expect(v.config.expansionTiles).toBe(true);
    expect(v.seats.map(s => s.id)).toEqual(seats.map(s => s.playerId));
  }, 12_000);

  it("同一派对先后传六人名单：未声明新钩子的璀璨宝石对决仍只分2席，基础卡斯卡迪亚只分4席", async () => {
    const { dial, ca, duel, party } = await lab({ expansion: LANDMARK_EXPANSION_CATALOG, includeDuel: true });
    const sockets = await Promise.all(Array.from({ length: 6 }, () => dial())), h = sockets[0];
    const host = ok(await ack<PAck>(h, "party:create", { name: "派对房主" }));
    for (let i = 1; i < sockets.length; i++) ok(await ack<PAck>(sockets[i], "party:join", { code: host.code, name: "派对成员" + i }));
    const membership = () => party.rooms.get(host.code)!;
    expect(party.adapters.get("sd")?.seatLimit).toBeUndefined();
    ok(await ack(h, "party:start", { code: host.code, token: host.token, game: "sd" }));
    const sd = membership().status;
    expect(sd.type).toBe("IN_GAME");
    if (sd.type !== "IN_GAME") throw Error("没有进入对决");
    expect(sd.seatMemberIds).toHaveLength(2); expect(duel!.rooms.get(sd.code)!.file.players).toHaveLength(2);
    ok(await ack(h, "party:back", { code: host.code, token: host.token }));
    ok(await ack(h, "party:start", { code: host.code, token: host.token, game: "ca", settings: { mode: "standard" } }));
    const plain = membership().status;
    expect(plain.type).toBe("IN_GAME");
    if (plain.type !== "IN_GAME") throw Error("没有进入基础卡斯卡迪亚");
    expect(plain.seatMemberIds).toHaveLength(4); expect(ca.rooms.get(plain.code)!.seatLimit).toBe(4);
    expect(membership().members.filter(m => !m.activeSeat)).toHaveLength(2);
  });

  it("实物目录上六人派对走完反序六次、恢复旧座、120手结算和派对原设置重开", async () => {
    const expansion = LANDMARK_EXPANSION_CATALOG;
    const first = await lab({ expansion });
    const people = await Promise.all(Array.from({ length: 6 }, () => first.dial()));
    const host = ok(await ack<PAck>(people[0], "party:create", { name: "地标房主" }));
    const parents = [host];
    for (let i = 1; i < people.length; i++)
      parents.push(ok(await ack<PAck>(people[i], "party:join", { code: host.code, name: "地标访客" + i })));
    const entering = people.map(s => new Promise<Seat>(r => s.once("party:enter", r)));
    ok(await ack(people[0], "party:start", { code: host.code, token: host.token, game: "ca",
      settings: { mode: "standard", landmarks: true } }));
    const seats = await Promise.all(entering);
    for (let i = 0; i < people.length; i++) await view(people[i], seats[i]);
    const before = await view(people[0], seats[0]);
    expect(before.seatLimit).toBe(6); expect(before.seats).toHaveLength(6);
    expect((await act(people[0], seats[0], { type: "SET_CONFIG", options: { mode: "standard" } })).ok).toBe(false);
    const outsider = await first.dial();
    const overflow = ok(await ack<PAck>(outsider, "party:join", { code: host.code, name: "第七位" }));
    expect(overflow.enter).toBeNull();
    let v = ok(await act(people[0], seats[0], { type: "START" })).snapshot!;
    expect(v.info?.landmarks?.setupTiles?.length).toBe(6); expect(v.info?.market).toEqual([]);
    const openingFirstId = v.info!.landmarks!.firstSeatId;
    const openingIndex = seats.findIndex(s => s.playerId === openingFirstId);
    const reverse = seats.map((_, i) => seats[(openingIndex + 5 - i + 6) % 6].playerId);
    const state0 = first.ca.rooms.get(seats[0].code)!.file.state!;
    expect(state0.deck.length + state0.landmarks!.setupTiles!.length).toBe(129);
    expect(state0.bag).toHaveLength(135);
    for (let i = 0; i < 3; i++) {
      expect(v.info?.activeSeatId).toBe(reverse[i]);
      const index = seats.findIndex(s => s.playerId === reverse[i]);
      v = ok(await act(people[index], seats[index], { type: "ACT", input: chooseCaAutoAction(v.info!) })).snapshot!;
    }
    expect(v.info?.turn).toBe(1); expect(v.lastPlacement).toBeUndefined();
    const save = structuredClone(first.ca.rooms.get(seats[0].code)!.file.state);
    await first.shut();

    const next = await lab({ root: first.root, expansion });
    const resumed = await Promise.all(Array.from({ length: 6 }, () => next.dial()));
    for (let i = 0; i < resumed.length; i++) {
      const parent = ok(await ack<PAck>(resumed[i], "party:join", { code: host.code, token: parents[i].token }));
      expect(parent.enter?.playerId).toBe(seats[i].playerId);
      const child = await view(resumed[i], seats[i]);
      expect(child.me).toBe(i); expect(child.seats).toHaveLength(6);
    }
    expect(next.ca.rooms.get(seats[0].code)!.file.state).toEqual(save);
    v = await view(resumed[5], seats[5]);
    expect(JSON.stringify(v)).not.toContain('"deck":'); expect(JSON.stringify(v)).not.toContain('"bag":');
    expect(v.info?.landmarks?.setupTiles?.length).toBe(3);
    for (let i = 3; i < 6; i++) {
      expect(v.info?.activeSeatId).toBe(reverse[i]);
      const index = seats.findIndex(s => s.playerId === reverse[i]);
      v = ok(await act(resumed[index], seats[index], { type: "ACT", input: chooseCaAutoAction(v.info!) })).snapshot!;
    }
    expect(v.info?.market).toHaveLength(4); expect(v.info?.landmarks?.setupTiles).toBeNull();
    expect(v.info?.activeSeatId).toBe(openingFirstId); expect(v.info?.turn).toBe(1);
    for (let i = 0; i < 120; i++) {
      const index = seats.findIndex(s => s.playerId === v.info?.activeSeatId);
      expect(index).toBeGreaterThanOrEqual(0);
      v = ok(await act(resumed[index], seats[index], { type: "ACT", input: chooseCaAutoAction(v.info!) })).snapshot!;
    }
    expect(v.phase).toBe("finished"); expect(v.ranking).toHaveLength(6);
    expect(v.info?.players.map(p => p.turns)).toEqual([20, 20, 20, 20, 20, 20]);
    const replay = resumed.map(s => new Promise<Seat>(r => s.once("party:enter", r)));
    ok(await ack(resumed[0], "party:again", { code: host.code, token: host.token }));
    const replaySeats = await Promise.all(replay), fresh = await view(resumed[5], replaySeats[5]);
    expect(fresh.config).toEqual(v.config);
    expect(fresh.seatLimit).toBe(6); expect(fresh.seats).toHaveLength(6);
    expect(fresh.phase).toBe("waiting");
    expect(replaySeats[5].code).not.toBe(seats[5].code);
    expect((await ack(resumed[5], E.join, seats[5])).ok).toBe(false);
  }, 14_000);
});

describe("卡斯卡迪亚 · 派对三路玩法入口与再开", () => {
  it.each<{ name: string; options: CaConfig; turns: number; setup: number }>([
    { name: "独立中级", options: { mode: "intermediate", familyMajority: false }, turns: 20, setup: 0 },
    { name: "快速局", options: { mode: "standard", quick: true }, turns: 15, setup: 0 },
    { name: "地标剧本", options: { mode: "standard", scenarioId: "landmarks-11" }, turns: 20, setup: 2 },
  ])("$name：真实两真人子桌、结算及继承玩法", async ({ options, turns, setup }) => {
    const { ca, party, dial } = await lab({ expansion: LANDMARK_EXPANSION_CATALOG, wildlife: true });
    const people = await Promise.all([dial(), dial()]);
    const h = people[0], parent = ok(await ack<PAck>(h, "party:create", { name: "树冠房主" }));
    ok(await ack<PAck>(people[1], "party:join", { code: parent.code, name: "湿地伙伴" }));
    const req = { code: parent.code, token: parent.token, game: "ca" };
    const mixed = { mode: "standard", quick: true, scenarioId: "landmarks-11" };
    const deny = await ack(h, "party:start", { ...req, settings: mixed });
    expect(deny).toMatchObject({ ok: false, error: "快速局与官方剧本不能同开" });
    expect(party.rooms.get(parent.code)?.status.type).toBe("LOBBY");
    expect(ca.rooms.size).toBe(0);
    const pending = people.map(s => new Promise<Seat>(r => s.once("party:enter", r)));
    ok(await ack(h, "party:start", { ...req, settings: options }));
    const seats = await Promise.all(pending);
    const waitingViews = await Promise.all(people.map((s, i) => view(s, seats[i])));
    const config = waitingViews[0].config;
    expect(config).toMatchObject(options);
    expect(waitingViews[0]).toMatchObject({ party: true, phase: "waiting", startGate: { minimum: options.quick ? 2 : 1 } });
    expect(waitingViews[1].config).toEqual(config);
    let v = ok(await act(h, seats[0], { type: "START" })).snapshot!;
    expect(v.info?.mode).toBe(options.mode);
    expect(v.info?.scenarioId).toBe(options.scenarioId);
    let picked = 0, placements = 0, bonuses = 0;
    while (v.phase === "playing") {
      const i = seats.findIndex(s => s.playerId === v.info!.activeSeatId);
      const input = chooseCaAutoAction(v.info!);
      if (input.type === "setup-keystone") picked++;
      else placements++;
      expect(picked + placements).toBeLessThanOrEqual(setup + turns * 2);
      v = ok(await act(people[i], seats[i], { type: "ACT", input })).snapshot!;
      const bonus = chooseCaQuickAutoAction(v.info!, seats[i].playerId);
      if (bonus) {
        v = ok(await act(people[i], seats[i], { type: "ACT", input: bonus })).snapshot!;
        bonuses++;
      }
    }
    expect([picked, placements, bonuses]).toEqual([setup, turns * 2, options.quick ? 10 : 0]);
    expect(v.info?.players.map(p => p.turns)).toEqual([turns, turns]);
    expect(v.info?.scenarioResults?.length).toBe(options.scenarioId ? 2 : undefined);
    expect((await view(people[1], seats[1])).info?.results).toEqual(v.info?.results);
    const next = people.map(s => new Promise<Seat>(r => s.once("party:enter", r)));
    // Parent accepts only trusted replay settings; options injected by clients cannot change this table.
    ok(await ack(h, "party:again", { code: parent.code, token: parent.token, settings: mixed }));
    const replay = await Promise.all(next);
    expect(replay[0].code).not.toBe(seats[0].code);
    expect((await ack(people[1], E.join, seats[1])).ok).toBe(false);
    for (let i = 0; i < people.length; i++) {
      const after = await view(people[i], replay[i]);
      expect(after).toMatchObject({ party: true, phase: "waiting", config, info: null });
    }
    v = ok(await act(h, replay[0], { type: "START" })).snapshot!;
    expect(v.info?.mode).toBe(options.mode);
    expect(v.info?.scenarioId).toBe(options.scenarioId);
    expect(v.info?.landmarks?.setupTiles?.length ?? 0).toBe(setup);
    expect(v.info?.quick?.seats.map(p => p.pairs.length)).toEqual(options.quick ? [5, 5] : undefined);
  }, 12_000);
});
