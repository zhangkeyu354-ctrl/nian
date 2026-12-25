import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { newCampaign } from "../../../packages/boss-fighters/src/index.ts";
import { attachBossFighters } from "../src/bf-rooms.ts";
import { deviceKey, SaveStore } from "../src/saves.ts";
import { attachTt, cleanProgress } from "../src/tt-rooms.ts";
import { takeTimeParty } from "../src/party-adapters/tt.ts";

const temp = () => mkdtempSync(join(tmpdir(), "saves-"));
const mate = (device: string, name = device, slot?: string) => ({ device, name, ...(slot ? { slot } : {}) });

describe("关卡存档：一桌人的进度", () => {
  it("同一房间反复存只有一份；重启后还在；来的人越多越靠前", () => {
    const dir = temp(), s = new SaveStore(dir);
    const code = s.write("bf", "r1", { level: 1 }, { title: "第 2 关" }, [mate("a"), mate("b")]);
    expect(s.write("bf", "r1", { level: 2 }, { title: "第 3 关" }, [mate("a")])).toBe(code);
    s.write("bf", "r2", { level: 7 }, { title: "第 8 关" }, [mate("a"), mate("c")]);
    s.write("tt", "r3", {}, { title: "别的游戏" }, [mate("a")]);
    const again = new SaveStore(dir);
    expect(again.of("bf", ["a", "b"]).map(m => m.title)).toEqual(["第 3 关", "第 8 关"]);
    expect(again.of("bf", ["c"]).map(m => m.title)).toEqual(["第 8 关"]);
    expect(again.of("bf", ["x"])).toEqual([]);
    expect(again.read(again.byCode("bf", code!)!.id)).toEqual({ level: 2 });
  });
  it("存档被新房间接走后，旧房间再打会另存一份，不会互相盖掉", () => {
    const s = new SaveStore(temp()), code = s.write("bf", "old", { level: 3 }, { title: "3" }, [mate("a")])!;
    s.bind(s.byCode("bf", code)!.id, "new");
    expect(s.write("bf", "new", { level: 4 }, { title: "4" }, [mate("a")])).toBe(code);
    const other = s.write("bf", "old", { level: 9 }, { title: "9" }, [mate("b")], code)!;
    expect(other).not.toBe(code);
    expect(s.read(s.byCode("bf", code)!.id)).toEqual({ level: 4 });
    expect(s.read(s.byCode("bf", other)!.id)).toEqual({ level: 9 });
  });
  it("从头开始时旧存档留着；读档失败能退回去；没进度的不给人看；放太久的清掉；坏文件不影响启动", () => {
    let now = 1_000; const dir = temp(), s = new SaveStore(dir, () => now), a = s.write("bf", "r", { level: 3 }, { title: "3" }, [mate("a")])!;
    s.release("r"); const b = s.write("bf", "r", { level: 0 }, { title: "" }, [mate("a")])!;
    expect(b).not.toBe(a); expect(s.of("bf", ["a"]).map(m => m.code)).toEqual([a]);
    s.bind(s.byCode("bf", a)!.id, "r")(); expect(s.bound("r")!.code).toBe(b); expect(s.byCode("bf", a)!.room).toBeNull();
    writeFileSync(join(dir, "0123456789abcdef.json"), "{坏的");
    expect(new SaveStore(dir, () => now).of("bf", ["a"])).toHaveLength(1);
    now += 401 * 24 * 3600_000; expect(new SaveStore(dir, () => now).byCode("bf", a)).toBeNull();
  });
});

describe("魔王试炼接上通用存档（真连接）", () => {
  const stop: (() => void)[] = [];
  afterEach(() => { for (const f of stop.splice(0)) f(); });
  async function server(root: string) {
    const http = createServer(), io = new Server(http), store = attachBossFighters(io, join(root, "bf-rooms"), { maxRooms: 50, idleMs: 1e9 }), tt = attachTt(io, join(root, "tt-rooms"));
    await new Promise<void>(ok => http.listen(0, "127.0.0.1", ok)); const url = "http://127.0.0.1:" + (http.address() as AddressInfo).port;
    const close = () => { io.close(); http.close(); }; stop.push(close);
    const phone = async (n: number | null) => {
      const s: Socket = connect(url, { transports: ["websocket"], forceNew: true, ...(n === null ? {} : { extraHeaders: { cookie: `zl_d=${String(n).repeat(24)}.2026-12-01` } }) }); stop.push(() => s.close());
      await new Promise<void>(ok => s.on("connect", () => ok()));
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return (event: string, req: object) => s.timeout(3000).emitWithAck(event, req) as Promise<any>;
    };
    return { store, tt, phone, close };
  }
  type Phone = Awaited<ReturnType<Awaited<ReturnType<typeof server>>["phone"]>>;
  const sit = async (p: Phone, code: string, name: string) => { const { token } = await p("bf:claim", { code, name }); return (action: object) => p("bf:lobby", { code, token, action }); };

  it("打过以后，隔天换个人开房间、换了昵称，也能接着打，并回到自己的英雄", async () => {
    const root = temp(), one = await server(root), a = await one.phone(1), b = await one.phone(2);
    const { code } = await a("bf:create", {}), A = await sit(a, code, "甲"), B = await sit(b, code, "乙");
    await A({ type: "PICK", race: "dwarf", cls: "warrior" }); await B({ type: "PICK", race: "elf", cls: "mage" });
    expect((await A({ type: "START" })).ok).toBe(true);
    // 一场都没打完时不算进度
    const c0 = await one.phone(1), r0 = (await c0("bf:create", {})).code; await sit(c0, r0, "甲"); expect((await c0("saves:list", { game: "bf", code: r0 })).saves).toEqual([]);
    const room = one.store.rooms.get(code)!; room.file.campaign!.progress = 3; room.file.campaign!.results = { stoneGolem: { losses: 1 } }; one.store.save(room);
    // 存盘内容里没有设备原编号
    const saves = join(root, "saves"); expect(readdirSync(saves).map(f => readFileSync(join(saves, f), "utf8")).join()).not.toContain("1".repeat(24));

    const b2 = await one.phone(2), r2 = (await b2("bf:create", {})).code; await sit(b2, r2, "乙乙");
    const a2 = await one.phone(1); await sit(a2, r2, "甲甲"); const stranger = await one.phone(9); await sit(stranger, r2, "路人");
    const list = await b2("saves:list", { game: "bf", code: r2 });
    expect(list).toMatchObject({ host: true, open: true, saves: [{ title: "接下来：第 4 关 石魔像", names: ["甲", "乙"], here: 2 }] });
    expect((await stranger("saves:list", { game: "bf", code: r2 })).saves).toEqual([]);
    expect(await a2("saves:load", { game: "bf", code: r2, id: list.saves[0].id })).toMatchObject({ ok: false, error: "只有房主可以接着上次打" });
    // 人比英雄多：读不了，存档还归原来的房间
    expect((await b2("saves:load", { game: "bf", code: r2, id: list.saves[0].id })).error).toContain("坐不下");
    expect(one.store.saves.bound(`bf:${code}:${room.file.createdAt}`)).not.toBeNull();
    const tokens = one.store.rooms.get(r2)!.file; tokens.seats = tokens.seats.filter(s => s.name !== "路人");
    expect((await b2("saves:load", { game: "bf", code: r2, id: list.saves[0].id })).ok).toBe(true);
    const file = one.store.rooms.get(r2)!.file;
    expect(file.seats.map(s => [s.name, s.race, s.bot])).toEqual([["甲甲", "dwarf", false], ["乙乙", "elf", false]]);
    expect(file.campaign!.progress).toBe(3); expect(file.bossId).toBe("stoneGolem"); expect(file.campaignCode).toBe(room.file.campaignCode);

    // 网站更新重启，房间全清掉，换第三个房间用存档码
    one.close(); rmSync(join(root, "bf-rooms"), { recursive: true });
    const two = await server(root), c = await two.phone(null), r3 = (await c("bf:create", {})).code; await sit(c, r3, "新手机");
    expect((await c("saves:load", { game: "bf", code: r3, saveCode: "ZZZZZZ" })).ok).toBe(false);
    expect((await c("saves:load", { game: "bf", code: r3, saveCode: file.campaignCode!.toLowerCase() })).ok).toBe(true);
    expect(two.store.rooms.get(r3)!.file.campaign!.progress).toBe(3);
  });

  it("时序谜局：打过才存；换房主开新桌能接着打，进度只多不少；派对房再来一局用同一份", async () => {
    const s = await server(temp()), a = await s.phone(1), b = await s.phone(2), { code } = await a("tt:create", {}), join = async (p: Phone, c: string, name: string) => { const { token } = await p("tt:claim", { code: c, name }); return { token, act: (action: object) => p("tt:act", { code: c, token, version: s.tt.get(c)!.file.version, action }) }; };
    const A = await join(a, code, "甲"); await join(b, code, "乙"); await A.act({ type: "BOOK", book: { tried: { "1-1": 2, "1-2": 1 }, done: { "1-1": { n: 2, tokens: [] } } } });
    const room = s.tt.get(code)!; expect(room.file.saveCode ?? null).toBeNull();
    await A.act({ type: "SETTINGS", settings: { clock: "1-2" } }); expect((await A.act({ type: "START" })).ok).toBe(true); expect(room.file.saveCode).toMatch(/^[A-Z0-9]{6}$/);
    room.transact(() => { const f = room.file; f.book.done["1-2"] = { n: 2, tokens: [] }; f.won.push("1-2"); f.state = null; });
    const b2 = await s.phone(2), r2 = (await b2("tt:create", {})).code, B = await join(b2, r2, "乙乙"); await B.act({ type: "BOOK", book: { tried: { "1-1": 9 }, done: {} } });
    const list = await b2("saves:list", { game: "tt", code: r2 }); expect(list).toMatchObject({ host: true, saves: [{ title: expect.stringContaining("接下来：1-3"), detail: "解开了 2 面钟", names: ["甲", "乙"] }] });
    expect((await b2("saves:load", { game: "tt", code: r2, id: list.saves[0].id })).ok).toBe(true); const now = s.tt.get(r2)!.file;
    expect(now).toMatchObject({ saveCode: room.file.saveCode, settings: { clock: "1-3" }, book: { tried: { "1-1": 9, "1-2": 1 } } }); expect(Object.keys(now.book.done)).toEqual(["1-1", "1-2"]);
    now.closed = true; const party = takeTimeParty(s.tt), again = party.start([{ name: "甲" }, { name: "乙" }], { hostIndex: 0, addBots: 0, settings: party.replaySettings!(r2) }), next = s.tt.get(again.code)!;
    next.save(); expect(next.file.saveCode).toBe(room.file.saveCode); expect(s.store.saves.bound(`tt:${again.code}:${next.file.createdAt}`)?.code).toBe(room.file.saveCode);
    expect(cleanProgress({ book: { tried: { "1-1": 1 } }, clock: "9-3", tokens: ["wrap", "x"], bonus: 99 })).toEqual({ book: { tried: { "1-1": 1 }, done: {} }, clock: "1-1", tokens: [], free: false, bonus: 3 }); expect(cleanProgress({ book: {} })).toBeNull();
  });

  it("以前记下的旧存档码照样能用，码不变，之后按人也找得到", async () => {
    const root = temp(); mkdirSync(join(root, "bf-campaigns")); const old = newCampaign("冒险团", [{ name: "甲", race: "dwarf", cls: "warrior" }, { name: "乙", race: "elf", cls: "mage" }]);
    old.progress = 2; old.results = { soulHuntress: { best: "pro", losses: 0 } }; writeFileSync(join(root, "bf-campaigns", "ABC234.json"), JSON.stringify(old));
    const s = await server(root), a = await s.phone(5), code = (await a("bf:create", {})).code; await sit(a, code, "甲");
    expect((await a("saves:load", { game: "bf", code, saveCode: "abc234" })).ok).toBe(true);
    expect(s.store.rooms.get(code)!.file.campaignCode).toBe("ABC234");
    expect(s.store.saves.of("bf", [deviceKey("5".repeat(24))]).map(m => m.code)).toEqual(["ABC234"]);
  });
});
