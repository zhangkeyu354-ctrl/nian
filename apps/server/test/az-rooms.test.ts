import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { AZRoom, AZ_TURN_MS, type AZFile } from "../src/az-rooms.ts";
import { azulParty } from "../src/party-adapters/az.ts";
import { AZ_EDITIONS, azSettings, botAz, waitingAz, type AzEdition } from "../../../packages/shared/src/az/index.ts";

const dir = mkdtempSync(join(tmpdir(), "az-rooms-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const act = (r: AZRoom, token: string, c: any, now?: number) => r.action(token, r.file.version, (r.file.seq[r.me(token)!.id] ?? 0) + 1, c, now);
function table(edition: AzEdition, humans: number, bots = 0, config = {}) {
  const r = AZRoom.create("AZ" + "ABCDE"[AZ_EDITIONS.findIndex(e => e.id === edition)] + (humans + 2), dir, { allowFixedSeed: true }), host = r.claim("甲");
  act(r, host.token, { type: "SET_SETTINGS", count: humans + bots, settings: { edition, config } });
  const seats = [host, ...Array.from({ length: humans - 1 }, (_, i) => r.claim("友" + i))];
  for (let i = 0; i < bots; i++) act(r, host.token, { type: "ADD_BOT", level: i ? "hard" : "normal" });
  for (const s of seats) act(r, s.token, { type: "READY" });
  act(r, host.token, { type: "START", seed: 77 });
  return { r, seats };
}
describe("花砖物语房间", () => {
  it.each(AZ_EDITIONS.map(e => e.id))("%s：真人挂机时每一步超时都有人机代走，能打到结算，重启后接着玩", (edition) => {
    let { r } = table(edition, 1, 1), now = Date.now() + 60_000, steps = 0;
    while (r.file.state!.phase !== "ended" && steps++ < 900) {
      now += r.file.players[waitingAz(r.file.state!)[0]].bot ? 9000 : AZ_TURN_MS + 9000;
      expect(r.botTick(now)).toBe(true);
      if (steps === 9) r = new AZRoom(JSON.parse(readFileSync(join(dir, r.code + ".json"), "utf8")) as AZFile, dir);
    }
    expect(r.file.state!.phase).toBe("ended");
    expect(r.file.state!.results).toHaveLength(2);
  }, 30_000);
  it("人数和版本要相配：双人对决只能两人，多出的人要先离座", () => {
    const r = AZRoom.create("AZQ2", dir), a = r.claim("甲");
    act(r, a.token, { type: "SET_SETTINGS", count: 4 }); r.claim("乙"); r.claim("丙");
    expect(() => act(r, a.token, { type: "SET_SETTINGS", settings: { edition: "duel", config: {} } })).toThrow("双人对决");
    act(r, a.token, { type: "KICK", seat: 2 });
    act(r, a.token, { type: "SET_SETTINGS", settings: { edition: "duel", config: {} } });
    expect(r.file.count).toBe(2);
    expect(() => act(r, a.token, { type: "SET_SETTINGS", count: 3 })).toThrow("双人对决");
    act(r, a.token, { type: "SET_SETTINGS", settings: { edition: "乱写", config: { wall: 9 } } });
    expect(r.file.settings).toEqual(azSettings());
  });
  it("只有轮到的人能走，走错不改局面；人机等动画演完才走", () => {
    const { r, seats } = table("base", 2), turn = waitingAz(r.file.state!)[0], before = JSON.stringify(r.file.state);
    expect(() => act(r, seats[1 - turn].token, { type: "PLAY", move: botAz(r.file.state!, turn, "normal") })).toThrow();
    expect(() => act(r, seats[turn].token, { type: "PLAY", move: { t: "take", from: 0, color: 9, line: 0 } })).toThrow();
    expect(JSON.stringify(r.file.state)).toBe(before);
    act(r, seats[turn].token, { type: "PLAY", move: botAz(r.file.state!, turn, "normal") });
    act(r, r.file.players[0].token, { type: "TAKEOVER", seat: 1 });
    expect(r.botTick(Date.now())).toBe(false);
    expect(r.snapshot(seats[0].token).endsAt).toBeTruthy();
    expect(JSON.stringify(r.snapshot(seats[0].token))).not.toContain('"seed"');
  });
  it("开房间：设置原样带入，双人对决只给两席，同一批人再来沿用", () => {
    const rooms = new Map<string, AZRoom>(), party = azulParty(rooms, dir), settings = { edition: "garden", config: { wheel: "alt", cards: true } };
    expect(party.seatLimit({ edition: "duel" })).toBe(2);
    expect(party.seatLimit(undefined)).toBe(4);
    const out = party.start([{ name: "甲" }, { name: "乙" }] as any, { addBots: 1, settings } as any), r = rooms.get(out.code)!;
    expect(r.file.settings).toEqual(settings);
    expect(r.file.players).toHaveLength(3);
    let now = Date.now() + 60_000;
    for (let i = 0; i < 900 && r.file.state!.phase !== "ended"; i++) r.botTick(now += AZ_TURN_MS + 9000);
    expect(party.replaySettings(out.code)).toEqual(settings);
    expect(party.result(out.code)!.ranking).toHaveLength(3);
  }, 30_000);
});
