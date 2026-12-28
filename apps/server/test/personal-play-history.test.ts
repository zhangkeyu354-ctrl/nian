import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPersonalPlayHistory, historyMarker, historyTableState, type HistoryPacket, type HistoryTable } from "../src/personal-play-history.ts";

const at = Date.now();
const table = (state: HistoryTable["state"], people = ["a","b"], marker = "room1", lastActivity = at): HistoryTable =>
  ({name:"un:ABCD", game:"un", marker, state, members:new Set(people), lastActivity});
describe("个人对局记录", () => {
  it("候场不记；真实开局，断线不计时，重连同一局，完成不重记，连开是另一局", () => {
    const sent: Array<[string,HistoryPacket]> = [];
    const w = createPersonalPlayHistory((d,p) => sent.push([d,p]));
    w.sample([table("wait")],at); expect(sent).toHaveLength(0);
    w.sample([table("play")],at+2_000);
    const first = sent[0][1].id;
    expect(sent.map(([d,p]) => [d,p.status,p.ms])).toEqual([["a","active",0],["b","active",0]]);
    w.sample([table("play")],at+4_000);
    w.sample([table("play",["b"])],at+6_000);
    w.sample([table("play",["b"])],at+8_000);
    w.sample([table("play")],at+10_000);
    w.sample([table("play")],at+12_000);
    w.sample([table("over")],at+14_000);
    const a = sent.filter(([d])=>d==="a").map(([,p])=>p);
    expect(a.map(p=>p.status)).toEqual(["active","interrupted","active","finished"]);
    expect(a.at(-1)).toMatchObject({id:first,ms:4000});
    const n=sent.length; w.sample([table("over")],at+16_000); expect(sent).toHaveLength(n);
    w.sample([table("play")],at+18_000);
    expect(sent.at(-1)![1].id).not.toBe(first);
  });
  it("different tables and devices isolated; no idle or suspended time", () => {
    const sent: Array<[string,HistoryPacket]> = [];
    const w = createPersonalPlayHistory((d,p)=>sent.push([d,p]));
    w.sample([table("play",["a"])],at);
    w.sample([table("play",["a"])],at+2_000);
    w.sample([table("play",["a"])],at+610_000);
    w.sample([table("play",["a"])],at+612_000);
    w.sample([table("play",["a"]),{...table("play",["b"]), name:"un:WXYZ"}],at+614_000);
    w.sample([table("over",["a"])],at+616_000);
    expect(sent.filter(([d])=>d==="a").at(-1)![1].ms).toBe(2_000);
    expect(sent.filter(([d])=>d==="b").every(([,p])=>p.id!==sent[0][1].id)).toBe(true);
  });
  it("保存仅有牌桌识别信息，跨进程保持局号但计时 epoch 不同", () => {
    const dir=mkdtempSync(join(tmpdir(),"history-test-")), file=join(dir,"rounds.json");
    try {
      const packets:HistoryPacket[]=[];
      let w=createPersonalPlayHistory((_d,p)=>packets.push(p),file);
      w.sample([table("play",["private-device"])],at);
      expect(readFileSync(file,"utf8")).not.toContain("private-device");
      w=createPersonalPlayHistory((_d,p)=>packets.push(p),file);
      w.sample([table("play",["private-device"])],at+5000);
      expect(packets[0].id).toBe(packets[1].id);
      expect(packets[0].epoch).not.toBe(packets[1].epoch);
      w.sample([table("play",["private-device"],"room2")],at+6000);
      expect(packets.at(-1)!.id).not.toBe(packets[0].id);
    } finally { rmSync(dir,{recursive:true,force:true}); }
  });
  it("准备阶段不计时，卡牌或操作状态变化不改变 match marker",()=>{
    expect(historyTableState("play",{file:{stage:"draft"}})).toBe("wait");
    expect(historyMarker({file:{createdAt:1,match:2,state:{round:1}}})).toBe(historyMarker({file:{createdAt:1,match:2,state:{round:99}}}));
    expect(historyMarker({file:{createdAt:1,match:2}})).not.toBe(historyMarker({file:{createdAt:1,match:3}}));
  });
});
