/** JinxO 测试用：几位用联机协议直接出手的假玩家，凑够一桌，只留两个真浏览器来点。 */
import { io, type Socket } from "socket.io-client";
import { JX_EVENTS as E, type JXSnapshot } from "../packages/shared/src/jx-protocol.ts";

/** 每个话题一组词；词少，容易撞 */
export const WORDS = [
  ["番茄", "黄瓜", "茄子", "土豆", "辣椒", "半夜饿了泡的那碗面"],
  ["小猫", "小狗", "长颈鹿", "熊猫", "企鹅", "会飞的西瓜虫"],
  ["游泳", "睡懒觉", "看电影", "爬山", "Netflix 追剧", "打羽毛球"],
];
export function random(seed: number) { let t = seed; return () => { t = (t * 1664525 + 1013904223) >>> 0; return t / 2 ** 32; }; }
export const pick3 = (t: number, r: () => number) => WORDS[t].map((w) => [r(), w] as const).sort((a, b) => a[0] - b[0]).slice(0, 3).map((x) => x[1]);

export class Bot {
  s: JXSnapshot | null = null; token = ""; busy = false; hold = false;
  constructor(public socket: Socket, public name: string, public code: string, public r: () => number) {}
  /** 派对房：先进派对，开局后拿到分给自己的座位 */
  static async party(url: string, code: string, name: string, r: () => number) {
    const socket = io(url, { transports: ["websocket"], forceNew: true });
    await new Promise<void>((ok) => socket.on("connect", () => ok()));
    const b = new Bot(socket, name, "", r);
    socket.on(E.update, (s: JXSnapshot) => { b.s = s; void b.think(); });
    socket.on("party:enter", async (seat: { code: string; token: string }) => {
      if (b.code === seat.code) return;
      b.code = seat.code; b.token = seat.token;
      const a = await socket.emitWithAck(E.join, { code: seat.code, token: seat.token });
      b.s = a.snapshot; if (b.s && !b.s.view && !b.s.players[b.s.mySeat!]?.ready) await b.act({ type: "READY" });
    });
    const a = await socket.emitWithAck("party:join", { code, name });
    if (!a.ok) throw Error(a.error);
    return b;
  }
  static async join(url: string, code: string, name: string, r: () => number) {
    const socket = io(url, { transports: ["websocket"], forceNew: true });
    await new Promise<void>((ok) => socket.on("connect", () => ok()));
    const b = new Bot(socket, name, code, r);
    socket.on(E.update, (s: JXSnapshot) => { b.s = s; void b.think(); });
    await socket.emitWithAck(E.join, { code });
    const a = await socket.emitWithAck(E.claim, { code, name });
    if (!a.ok) throw Error(a.error);
    b.token = a.token; b.s = a.snapshot;
    return b;
  }
  async act(action: object, callKey?: string) {
    const a = await this.socket.emitWithAck(E.action, { code: this.code, token: this.token, version: this.s!.version, seq: this.s!.nextSeq, ...(callKey !== undefined ? { callKey } : {}), action });
    if (a.snapshot) this.s = a.snapshot;
    return a;
  }
  /** 轮到自己就随便出一手；hold 时停手 */
  async think() {
    const v = this.s?.view, me = this.s?.mySeat;
    if (!v || me == null || this.busy || this.hold) return;
    let c: object | null = null;
    const open = v.boards[me].map((x, i) => (x && x.mark === "open" ? i : -1)).filter((i) => i >= 0);
    if (v.phase === "CHOOSE" && v.topicBallot && v.topicVote == null && v.card) c = { type:"TOPIC_VOTE", cardId:v.card.id, index:Math.floor(this.r()*v.card.topics.length) };
    else if (v.phase === "CHOOSE" && !v.topicBallot && v.chooser === me) c = { type: "CHOOSE_TOPIC", index: Math.floor(this.r() * 3) };
    else if (v.phase === "WRITE" && !v.submitted.includes(me)) {
      const free = v.boards[me].map((x, i) => (x ? -1 : i)).filter((i) => i >= 0).sort(() => this.r() - 0.5);
      c = { type: "SUBMIT", answers: pick3(v.topicIndex, this.r).map((text, k) => ({ cell: free[k], text })) };
    } else if (v.phase === "CALL" && v.active === me) c = v.callable.length ? { type: "CALL", cell: v.callable[Math.floor(this.r() * v.callable.length)] } : { type: "PASS_CALL" };
    else if (v.phase === "MATCH" && v.call) {
      if (v.call.awaitConfirm) c = !v.call.reviewed?.includes(me) ? { type: "CONFIRM" } : null;
      else if (v.call.seat !== me && !v.call.done.includes(me)) c = { type: "CLAIM", cell: this.r() < 0.12 && open.length ? open[0] : null };
    } else if (v.phase === "VOTE" && v.call) {
      const k = v.call.claims.find((x) => !x.auto && (v.manualBallot || x.challengedBy.length) && x.seat !== me && !(me in x.votes));
      if (k) c = { type: "VOTE", target: k.seat, ok: this.r() < 0.5 };
    } else if (v.phase === "ROUND_END" && !v.nextReady.includes(me)) c = { type: "NEXT_ROUND" };
    if (!c) return;
    this.busy = true;
    await new Promise((r) => setTimeout(r, 60 + this.r() * 200));
    if (!this.hold) await this.act(c, v.call && ["CLAIM", "CHALLENGE", "CONFIRM", "VOTE"].includes((c as {type?: string}).type ?? "") ? v.round + ":" + v.calledTexts.length : undefined);
    this.busy = false;
    if (!this.hold) setTimeout(() => void this.think(), 30);
  }
}
