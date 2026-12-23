/** 画物语测试用：几位用联机协议直接出牌的假玩家，凑够一桌，只留一两个真浏览器来点。 */
import { io, type Socket } from "socket.io-client";
import { HW_EVENTS as E, type HWSnapshot } from "../../packages/shared/src/hw-protocol.ts";

const CLUES = ["风停了", "回不去的夏天", "嘘", "一个人的派对也要好好吃饭", "远方的信", "他忘了自己为什么出门，却记得要带伞"];
export class Bot {
  s: HWSnapshot | null = null; token = ""; busy = false; hold = false;
  constructor(public socket: Socket, public name: string, public code: string, public r: () => number) {}
  static async join(url: string, code: string, name: string, r: () => number) {
    const socket = io(url, { transports: ["websocket"], forceNew: true });
    await new Promise<void>((ok) => socket.on("connect", () => ok()));
    const b = new Bot(socket, name, code, r);
    socket.on(E.update, (s: HWSnapshot) => { b.s = s; void b.think(); });
    await socket.emitWithAck(E.join, { code });
    const a = await socket.emitWithAck(E.claim, { code, name });
    if (!a.ok) throw Error(a.error);
    b.token = a.token; b.s = a.snapshot;
    return b;
  }
  async act(action: object) {
    const a = await this.socket.emitWithAck(E.action, { code: this.code, token: this.token, version: this.s!.version, seq: this.s!.nextSeq, action });
    if (a.snapshot) this.s = a.snapshot;
    return a;
  }
  /** 轮到自己就随便出一手；hold 时停手 */
  async think() {
    const v = this.s?.view, me = this.s?.mySeat;
    if (!v || me == null || this.busy || this.hold) return;
    const pick = <T,>(a: T[]) => a[Math.floor(this.r() * a.length)];
    let c: object | null = null;
    if (v.phase === "TELL" && v.storyteller === me) c = { type: "TELL", clue: pick(CLUES), ...(v.variant === "party" ? {} : { card: pick(v.hand) }) };
    else if (v.phase === "SUBMIT" && v.canSubmit) c = { type: "SUBMIT", cards: v.hand.slice(0, v.submitCount) };
    else if (v.phase === "VOTE" && v.voters.includes(me) && !v.voted[me]) {
      const ok = v.table.map((_, i) => i).filter((i) => v.variant === "party" || !v.mySlots.includes(i)), two = v.variant === "double" || (v.variant === "party" && v.storyteller === me);
      c = { type: "VOTE", slot: pick(ok), ...(two ? { slot2: pick(ok) } : {}) };
    } else if (v.phase === "REVEAL" && !v.ready.includes(me)) c = { type: "NEXT" };
    if (!c) return;
    this.busy = true;
    await new Promise((r) => setTimeout(r, 120 + this.r() * 500));
    if (!this.hold) await this.act(c);
    this.busy = false;
    if (!this.hold) setTimeout(() => void this.think(), 30);
  }
}
export function random(seed: number) { let t = seed; return () => { t = (t * 1664525 + 1013904223) >>> 0; return t / 2 ** 32; }; }
