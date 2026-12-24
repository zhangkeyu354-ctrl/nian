/** 脑洞量表测试用：几位用联机协议直接操作的假玩家，凑够一桌，只留两个真浏览器来点。 */
import { io, type Socket } from "socket.io-client";
import { answerersND } from "../packages/naodong-scale/src/roles.ts";
import { ND_EVENTS as E, type NDSnapshot } from "../packages/shared/src/nd-protocol.ts";

const SAY = ["嗯", "敷个面膜就睡", "给前任发一条很长的消息然后撤回", "把整个冰箱搬到床边，再请一位厨师住进家里来吧好不好呀", "喝口水", "当场跳一支舞", "假装没听见，继续低头玩手机", "<b>买下一座岛</b>"];
export class NdBot {
  s: NDSnapshot | null = null; token = ""; busy = false; hold = false; peeked: string[] = [];
  constructor(public socket: Socket, public name: string, public code: string) {}
  static async join(url: string, code: string, name: string) {
    const socket = io(url, { transports: ["websocket"], forceNew: true });
    await new Promise<void>((ok) => socket.on("connect", () => ok()));
    const b = new NdBot(socket, name, code);
    socket.on(E.update, (s: NDSnapshot) => { b.take(s); void b.think(); });
    await socket.emitWithAck(E.join, { code });
    const a = await socket.emitWithAck(E.claim, { code, name });
    if (!a.ok) throw Error(a.error);
    b.token = a.token; b.take(a.snapshot);
    return b;
  }
  take(s: NDSnapshot) {
    this.s = s;
    // 写卡时不该收到别人的回答；翻开前不该收到别人的数字
    if (s.view?.phase === "ANSWER" && s.view.answers.some((x, i) => x !== null && i !== s.mySeat)) this.peeked.push("写卡时收到了别人的回答");
    if (s.view && s.view.phase !== "FINISHED" && s.view.finalNumbers) this.peeked.push("没打完就收到了数字");
  }
  async act(action: object) {
    const a = await this.socket.emitWithAck(E.action, { code: this.code, token: this.token, version: this.s!.version, seq: this.s!.nextSeq, ...(this.s!.view ? { round: this.s!.view.round } : {}), action });
    if (a.snapshot) this.take(a.snapshot);
    return a;
  }
  /** 轮到自己就出一手；hold 时停手 */
  async think() {
    const v = this.s?.view, me = this.s?.mySeat;
    if (!v || me == null || this.busy || this.hold) return;
    const cap = v.captain === me, left = answerersND(v).filter((i) => !v.revealed.some((r) => r.seat === i));
    let c: object | null = null;
    if (v.phase === "CHOOSE_TOPIC" && cap) c = { type: "CHOOSE_TOPIC", topicId: v.choices[0].id };
    else if (v.phase === "ANSWER" && answerersND(v).includes(me) && !v.players[me].ready) c = { type: "SUBMIT_ANSWER", text: SAY[(me + v.round) % SAY.length] };
    else if (v.phase === "ORDER" && cap) c = { type: "LOCK_ORDER", order: v.order };
    else if (v.phase === "REVEAL" && cap) c = { type: "REVEAL_NEXT" };
    else if (v.phase === "NAME" && cap) c = { type: "NAME_PLAYER", target: left[0] };
    else if (v.phase === "FLIP" && v.named === me) c = { type: "FLIP" };
    else if (v.phase === "EXPERT" && cap) c = { type: "GUESS_EXACT", target: left[0], guess: 5 };
    else if (v.phase === "ROUND_END" && cap) c = { type: "NEXT_ROUND" };
    if (!c) return;
    this.busy = true;
    await new Promise((r) => setTimeout(r, 250));
    if (!this.hold) await this.act(c);
    this.busy = false;
    if (!this.hold) setTimeout(() => void this.think(), 200);
  }
}
