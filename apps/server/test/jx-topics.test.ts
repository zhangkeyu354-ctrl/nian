import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import { JXRoom } from "../src/jx-rooms.ts";
import { jinxOParty } from "../src/party-adapters/jx.ts";

const four = ["甲", "乙", "丙", "丁"].map((name) => ({ name }));
it("JinxO 题目设置：默认标准，房主能改，改人数不会冲掉，派对房和再来一局都带上", () => {
  const dir = mkdtempSync(join(tmpdir(), "jx-topics-")), rooms = new Map<string, JXRoom>(), party = jinxOParty(rooms, dir);
  try {
    const room = JXRoom.create("ABCD", dir), a = room.claim("甲"), b = room.claim("乙");
    room.action(a.token, 1, { type: "SET_SETTINGS", count: 5 });
    expect(room.file.settings.topics).toBe("standard");
    room.action(a.token, 2, { type: "SET_SETTINGS", count: 5, topics: "advanced" });
    room.action(a.token, 3, { type: "SET_SETTINGS", count: 6 });
    expect(room.file.settings).toEqual({ count: 6, topics: "advanced" });
    expect(() => room.action(a.token, 4, { type: "SET_SETTINGS", count: 6, topics: "x" as never })).toThrow("没有这种题目");
    expect(() => room.action(b.token, 1, { type: "SET_SETTINGS", count: 6, topics: "mixed" })).toThrow("只有房主");

    expect(() => room.action(b.token,1,{type:"SET_SETTINGS",count:6,topicBallot:true})).toThrow(/房主/);
    expect(() => room.action(a.token,4,{type:"SET_SETTINGS",count:6,topicBallot:"开" as never})).toThrow(/选题方式/);
    room.action(a.token,4,{type:"SET_SETTINGS",count:6,topicBallot:true});
    room.action(a.token,5,{type:"SET_SETTINGS",count:5});
    expect(room.file.settings).toMatchObject({count:5,topicBallot:true,topics:"advanced"});
    room.action(a.token,6,{type:"SET_SETTINGS",count:5,topicBallot:false});
    expect(room.file.settings.topicBallot).not.toBe(true);
    const plain = party.start(four, { addBots: 0 }), adv = party.start(four, { addBots: 0, settings: { topics: "advanced" } });
    expect(rooms.get(plain.code)!.file.state!.topicMode).toBe("standard");
    expect(rooms.get(adv.code)!.file.state!.card!.id).toMatch(/^jx6/);
    const again = party.start(four, { addBots: 0, settings: party.replaySettings(adv.code) });
    expect(rooms.get(again.code)!.file.state!.topicMode).toBe("advanced");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it("十选一：房主设定传到派对和再来一局；保存后重进可改自己的票，不能延期或在超时后补票", () => {
  const dir = mkdtempSync(join(tmpdir(), "jx-ballot-")), rooms = new Map<string, JXRoom>(), party = jinxOParty(rooms, dir);
  const clock = vi.spyOn(Date, "now").mockReturnValue(1_800_000_000_000);
  try {
    const p = party.start(four, {addBots:0,settings:{topicBallot:true}}), room=rooms.get(p.code)!;
    const id=room.file.state!.card!.id, start=room.file.updatedAt, end=room.file.deadline!;
    expect(end-start).toBe(40_000);
    const player=room.file.players[1], cmd={type:"TOPIC_VOTE" as const,index:8,cardId:id};
    room.action(player.token,room.file.seq[player.id]+1,cmd,start+1000);
    const copy=new JXRoom(JSON.parse(readFileSync(join(dir,room.code+".json"),"utf8")),dir);
    expect(copy.snapshot(player.token).view).toMatchObject({topicVote:8,topicVoted:1});
    expect(copy.snapshot(room.file.players[2].token).view).toMatchObject({topicVote:null,topicVoted:1});
    copy.action(player.token,copy.file.seq[player.id]+1,{...cmd,index:6},end-1);
    expect(copy.file.deadline).toBe(end);
    expect(()=>copy.action(player.token,copy.file.seq[player.id]+1,cmd,end)).toThrow(/时间已到/);
    expect(copy.tick(end)).toBe(true); expect(copy.file.state!.topics[0]).toBe(room.file.state!.card!.topics[6]);
    const again=party.start(four,{addBots:0,settings:party.replaySettings(p.code)});
    expect(rooms.get(again.code)!.file.state!.card!.topics).toHaveLength(10);
  } finally { clock.mockRestore(); rmSync(dir,{recursive:true,force:true}); }
});
