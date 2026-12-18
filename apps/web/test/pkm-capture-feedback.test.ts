import { describe, expect, it } from "vitest";
import { confirmedBeat } from "../src/pkm/pkm-capture.ts";
import { createPkmGame, getPkmCard, viewPkmGame } from "../../../packages/splendor-pokemon/src/index.ts";
import type { PkmRoomSnapshot } from "../../../packages/shared/src/pkm-protocol.ts";

function state() { return createPkmGame(["a","b"],{seed:6}); }
const STARTER="pkm-004-1", NEXT="pkm-005-1";
const snapshot=(view: ReturnType<typeof viewPkmGame>, version: number, match = 1): PkmRoomSnapshot => ({
  version, match, view, code:"TEST", mySeat:"b", hostId:"a", players:[], count:2, party:false,
  phase:"playing", deadline:null, serverNow:0, notes:[],
});
describe("捕捉和进化确认演出", () => {
  it("只在服回公开新增牌后报告真实扣球，对两席投影一致", () => {
    const s=state();
    s.players[0]!.balls.black=3; s.players[0]!.balls.pink=2;
    const old=viewPkmGame(s,"b");
    s.players[0]!.balls.black=0; s.players[0]!.balls.pink=0; s.players[0]!.captured=[STARTER];
    const next=viewPkmGame(s,"b");
    expect(confirmedBeat(snapshot(old,4),snapshot(old,4))).toBeNull();
    expect(confirmedBeat(snapshot(old,4),snapshot(next,6))).toBeNull();
    expect(confirmedBeat(snapshot(old,4),snapshot(next,5,2))).toBeNull();
    expect(confirmedBeat(snapshot(old,4),snapshot(next,5))).toMatchObject({
      playerId:"a", card:getPkmCard(STARTER), from:null, paid:{black:3,pink:2},
    });
    expect(confirmedBeat(snapshot(old,4),snapshot(viewPkmGame(s,"a"),5))?.card.id).toBe(STARTER);
  });
  it("只用公开队伍和公开球，不因对手的私有预订触发；进化不报扣球", () => {
    const s=state(); s.players[0]!.captured=[STARTER];
    const old=viewPkmGame(s,"b");
    s.players[0]!.reserved=[NEXT];
    expect(confirmedBeat(snapshot(old,4),snapshot(viewPkmGame(s,"b"),5))).toBeNull();
    s.players[0]!.captured=[NEXT]; s.players[0]!.reserved=[]; s.players[0]!.tucked=[STARTER];
    expect(confirmedBeat(snapshot(old,5),snapshot(viewPkmGame(s,"b"),6))).toMatchObject({
      playerId:"a", card:getPkmCard(NEXT), from:getPkmCard(STARTER), paid:{black:0,pink:0,master:0},
    });
  });
});
