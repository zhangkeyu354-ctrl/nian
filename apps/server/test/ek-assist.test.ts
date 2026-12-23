import { expect, test } from "vitest";
import { ekClock, ekDefaultMove, type TableInfo } from "../src/ek-assist.ts";
import { PrivateTable, privateTableParty, type TableData } from "../src/private-table.ts";
import { originalConfig, createThreshold, thresholdWaitingSeat, type Card } from "../../../packages/threshold/src/engine.ts";
import { releaseEditions, isReleaseEdition, releaseRecipesForSeats } from "../../../packages/threshold/src/site-release.ts";

const publicInfo: TableInfo = { prompt: null, actionSeat: 0, remaining: 4, removed: [] };
const own = (cards: string[], known: string[] = []) => ({ cards, known });
const limit = (n: number) => n - 1;

test("only release-ready edition and recipe counts appear in menus", () => {
  expect(releaseEditions).toHaveLength(12);
  for (const k of ["barking", "streaking", "relay", "goodEvilZombie", "zombieApocalypse", "prototype"])
    expect(isReleaseEdition(k)).toBe(false);
  expect(releaseRecipesForSeats(2)).toEqual(["attack-2-to-4-printable", "black-hole-duo-printable", "lightning-kittens"]);
  expect(releaseRecipesForSeats(3)).toEqual(["attack-2-to-4-printable", "lightning-kittens"]);
  expect(releaseRecipesForSeats(5)).toEqual([]);
});

test("every responder shares one deadline; a real counter restarts it, not passing or reconnecting", () => {
  const info: TableInfo = { ...publicInfo, actionSeat: 1, prompt: "response",
    reply: { actor: 0, lastActor: 0, target: 1, blocked: false, kind: "request" } };
  const model = { match: 1, revision: 33, info, staffed: true, bot: false };
  const first = ekClock(model, undefined, 100)!;
  expect(first.ends).toBe(15_100);
  const pass = ekClock({ ...model, revision: 34, info: { ...info, actionSeat: 2 } }, first, 900)!;
  expect(pass.ends).toBe(first.ends);
  const reconnect = ekClock(model, pass, 1_100)!;
  expect(reconnect.ends).toBe(first.ends);
  const counter = ekClock({ ...model, revision: 35,
    info: { ...info, reply: { ...info.reply!, lastActor: 2, blocked: true } } }, reconnect, 4_000)!;
  expect(counter.ends).toBe(19_000);
  const paused = ekClock({ ...model, staffed: false }, reconnect, 5_100)!;
  expect(paused).toMatchObject({ ends: null, left: 10_000 });
  const resumed = ekClock(model, paused, 40_000)!;
  expect(resumed.ends).toBe(50_000);
});

test("timeouts and bots only choose legal visible default actions; a bot passes at the same beat with or without Nope", () => {
  const move = (prompt: string | null, cards: string[], extra: Partial<TableInfo> = {}) =>
    ekDefaultMove({ ...publicInfo, prompt, ...extra }, own(cards), "timeout", limit);
  expect(move(null, [])).toEqual({ op: "draw" });
  expect(move("recover", [])).toEqual({ op: "insert", depth: 4 });
  expect(move("give", ["recover", "mix"])).toEqual({ op: "give", index: 1 });
  expect(move("danger", ["mix","recover"])).toEqual({ op: "protect", index: 1 });
  expect(move("danger", [])).toEqual({ op: "forfeit" });
  expect(move("revive", [], { dead: [{ seat: 2 }] })).toEqual({ op: "revive", target: 2 });
  const response = { ...publicInfo, prompt: "response",
    reply: { actor: 1, lastActor: 1, target: 0, blocked: false, kind: "request" } };
  expect(ekDefaultMove(response, own(["mix"]), "bot", limit)).toEqual({ op: "pass" });
  expect(ekDefaultMove(response, own(["block"]), "bot", limit)).toEqual({ op: "block", index: 0 });
  expect(ekDefaultMove(response, own(["block"]), "timeout", limit)).toEqual({ op: "pass" });
  expect(ekDefaultMove({ ...response, reply: {...response.reply, lastActor: 0} }, own(["block"]), "bot", limit)).toEqual({ op: "pass" });
  expect(ekDefaultMove({ ...publicInfo, prompt: "arrange" }, own([], ["mix", "recover"]), "bot", limit))
    .toEqual({ op: "arrange", order: [0, 1] });
});

const core = createThreshold({ ...originalConfig, rng: n => n - 1 });
type Hand = ReturnType<typeof core.deal>["privateZones"][number];
const rules = { ...core, waitingSeat: thresholdWaitingSeat };
const make = (party: boolean, finallySave: (d: TableData<Hand>) => void = () => {}) =>
  new PrivateTable("EXA2", party, { min: 2, max: 3 }, rules, finallySave, undefined, undefined, true);

test("host may add/remove before start, bots have no usable credential and never become host", () => {
  let stored: TableData<Hand> | undefined;
  const table = make(false, d => {stored = d;});
  const a = table.claim("甲"), b = table.claim("乙");
  const da = table.connect(a.token);
  table.connect(b.token);
  const run = (token: string, cmd: object) => table.dispatch(token, table.version, cmd);
  expect(() => run(b.token, { type: "ADD_BOT" })).toThrow(/房主/);
  run(a.token, { type: "ADD_BOT" });
  const bot = stored!.seats.at(-1)!;
  expect(table.seat(bot.token)).toBe(-1);
  expect(table.view(bot.token)).toMatchObject({ me: -1, privateZone: null });
  expect(() => table.connect(bot.token)).toThrow(/凭证/);
  expect(() => run(a.token, { type: "TRANSFER", playerId: bot.id })).toThrow(/转让/);
  da();
  expect(table.sweepOrdinaryHost(Date.now() + 45_100)).toBe(true);
  expect(table.view().hostId).toBe(b.playerId);
  run(b.token, { type: "REMOVE_BOT", playerId: bot.id });
  expect(table.view().seats).toHaveLength(2);
});

test("party can fill a min seat, replace a waiting bot for human, then keep human/bot ordering", () => {
  const rooms = new Map<string, PrivateTable<Hand>>();
  const adapter = privateTableParty("ek", { min: 2, max: 3 }, rooms,
    () => { const r = make(true); rooms.set(r.code, r); return r; },
    r => rooms.delete(r.code), () => {}, true);
  const init = adapter.start([{ name: "主" }], { addBots: 2 });
  expect(init.seats).toHaveLength(1);
  const room = rooms.get(init.code)!;
  const second = adapter.join!(room.code, "新客")!;
  expect(second).not.toBeNull();
  expect(room.view().seats.map(s => s.name)).toEqual(["主", "新客", "人机1"]);
  expect(room.view().seats.map(s => !!s.bot)).toEqual([false, false, true]);
  expect(room.view().hostId).toBe(init.seats[0].playerId);
  expect(room.view(second.token)).toMatchObject({ me: 1, privateZone: null });
});

test("bot and timeout engine moves require current revision and a connected human", () => {
  const d = core.deal(2, { starter: 1 });
  d.privateZones = [{ cards: ["request"], known: [] }, { cards: ["recover"], known: [] }];
  (d.internal as { pile: Card[] }).pile = ["hazard", "mix"];
  const table = new PrivateTable("EXA2", false, { min: 2, max: 2 }, rules, () => {},
    { ...d, code: "EXA2", party: false, phase: "playing", version: 1, match: 1, hostId: "A",
      seats: [{id:"A",name:"甲",token:"a"},{id:"B",name:"人机1",token:"private",bot:true}] },
    undefined, true);
  expect(() => table.automationView(1)).toThrow();
  const disconnect = table.connect("a");
  expect(table.automationView(1).privateZone).toMatchObject({ cards: ["recover"] });
  expect(() => table.automationAct(0, 1, "bot", {op:"draw"})).toThrow();
  expect(() => table.automationAct(1, 1, "timeout", {op:"draw"})).toThrow();
  table.automationAct(1, 1, "bot", {op:"draw"});
  expect(table.view().info).toMatchObject({ prompt: "danger", actionSeat: 1 });
  table.automationAct(2, 1, "bot", {op:"protect", index:0});
  expect(table.view("a").privateZone).toMatchObject({ cards: ["request"] });
  expect(table.view().privateZone).toBeNull();
  disconnect();
  expect(() => table.automationAct(3, 1, "bot", {op:"insert", depth:1})).toThrow();
  table.connect("a");
  table.automationAct(3, 1, "bot", {op:"insert", depth:1});
  expect(table.view().info).toMatchObject({ actionSeat: 0, prompt: null });
  expect(table.view().systemMove).toEqual({ seat: 1, source: "bot" });
});
