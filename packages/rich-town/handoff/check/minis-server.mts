// 只给 minis-online.mts 用：启动真服务器，但“说句话”里写 MINI:游戏 就马上开那款小游戏；三号座位的画面总是慢 6 秒。
// PORT=3471 HOST=127.0.0.1 DBD_DATA_DIR=… npx tsx packages/rich-town/handoff/check/minis-server.mts
import { RichRoom } from "../../../../apps/server/src/rt-rooms.ts";
const R = RichRoom.prototype as any, play = R.play, caught = R.caught;
R.play = function (p: any, rev: unknown, x: any) {
  const g = /^MINI:([a-z]+)$/.exec(x?.text ?? "")?.[1]; if (!g) return play.call(this, p, rev, x);
  const f = this.file, before = structuredClone(f.state), s = f.state; s.ev = []; s.todo = [{ t: "end" }]; s.pend = { k: "mini", p: -1, game: g, who: s.players.map((_: unknown, i: number) => i), seed: 7, got: {}, bets: {}, all: true };
  f.table = null; f.rev++; f.version++; this.onStep(before, s, [], false); this.stepAt = this.bornAt = Date.now(); this.readyAt = this.openAt = this.shown = 0; this.picks = {}; this.pendRev = f.rev;
};
R.caught = function (p: any, rev: unknown, wake = false) { if (this.file.players.indexOf(p) === 2 && this.file.state?.pend?.k === "mini" && Date.now() - this.bornAt < 6000) { setTimeout(() => { try { caught.call(this, p, rev, wake); } catch { /* 已经换局面 */ } }, 6000 - (Date.now() - this.bornAt)); return; } return caught.call(this, p, rev, wake); };
await import("../../../../apps/server/src/main.ts");
