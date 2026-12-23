/** 截码战测试用：几位用联机协议直接出手的假玩家，凑够一桌，只留两个真浏览器来点。 */
import { io, type Socket } from "socket.io-client";
import { DC_EVENTS as E, type DCSnapshot } from "../packages/shared/src/dc-protocol.ts";

/** 长短都有，好查排版 */
export const CLUES = ["夏天", "很贵", "小时候", "一到晚上就想起来的那种", "圆的", "Netflix", "会飞", "外婆家门口", "不能说的秘密", "红色", "排队两小时才买到手的东西", "海边", "安静", "学校", "咸", "爷爷每天早上都要做的一件事情"];
export function random(seed: number) { let t = seed; return () => { t = (t * 1664525 + 1013904223) >>> 0; return t / 2 ** 32; }; }
export const pickCode = (r: () => number) => [1, 2, 3, 4].map((d) => [r(), d] as const).sort((a, b) => a[0] - b[0]).slice(0, 3).map((x) => x[1]);
export const pickClues = (r: () => number, words: string[]) => { const c = CLUES.filter((x) => !words.some((w) => x.includes(w))); return Array.from({ length: 3 }, () => c.splice(Math.floor(r() * c.length), 1)[0]); };

export class Bot {
  s: DCSnapshot | null = null; token = ""; busy = false; hold = false;
  /** 自己拿主意；返回 null 表示先等等，undefined 走默认 */
  plan?: (b: Bot) => object | null | undefined;
  constructor(public socket: Socket, public name: string, public code: string, public r: () => number) {}
  private listen() { this.socket.on(E.update, (s: DCSnapshot) => { this.s = s; void this.think(); }); }
  static async connect(url: string, name: string, r: () => number) {
    const socket = io(url, { transports: ["websocket"], forceNew: true });
    await new Promise<void>((ok) => socket.on("connect", () => ok()));
    const b = new Bot(socket, name, "", r); b.listen(); return b;
  }
  /** 派对房：先进派对，开局后拿到分给自己的座位 */
  static async party(url: string, code: string, name: string, r: () => number) {
    const b = await Bot.connect(url, name, r);
    b.socket.on("party:enter", async (seat: { code: string; token: string }) => {
      if (b.code === seat.code) return;
      b.code = seat.code; b.token = seat.token;
      const a = await b.socket.emitWithAck(E.join, { code: seat.code, token: seat.token });
      b.s = a.snapshot; if (b.s && !b.s.view && !b.s.players[b.s.mySeat!]?.ready) await b.act({ type: "READY" });
    });
    const a = await b.socket.emitWithAck("party:join", { code, name });
    if (!a.ok) throw Error(a.error);
    return b;
  }
  static async create(url: string, name: string, r: () => number) { const b = await Bot.connect(url, name, r), a = await b.socket.emitWithAck(E.create, {}); await b.sit(a.code); return b; }
  static async join(url: string, code: string, name: string, r: () => number) { const b = await Bot.connect(url, name, r); await b.sit(code); return b; }
  private async sit(code: string) {
    this.code = code;
    await this.socket.emitWithAck(E.join, { code });
    const a = await this.socket.emitWithAck(E.claim, { code, name: this.name });
    if (!a.ok) throw Error(a.error);
    this.token = a.token; this.s = a.snapshot;
  }
  async act(action: object) {
    const a = await this.socket.emitWithAck(E.action, { code: this.code, token: this.token, version: this.s!.version, seq: this.s!.nextSeq, action });
    if (a.snapshot) this.s = a.snapshot;
    return a;
  }
  default(): object | null {
    const v = this.s!.view!, me = this.s!.mySeat!, t = v.myTeam, T = v.teams[t], enc = T.encryptor === me;
    if (v.phase === "CLUE" && enc && !T.clueDone) return { type: "CLUE", clues: pickClues(this.r, v.myWords) };
    if (v.phase === "GUESS" && !enc && !T.done.decode) return { type: "GUESS", kind: "decode", guess: pickCode(this.r) };
    if (v.phase === "GUESS" && v.needIntercept && !T.done.intercept) return { type: "GUESS", kind: "intercept", guess: pickCode(this.r) };
    if (v.phase === "RESULT" && !v.nextReady.includes(me)) return { type: "NEXT_ROUND" };
    if (v.phase === "TIEBREAK" && !v.myTiebreakDone) return { type: "TIEBREAK", words: ["月亮", "火锅", "长城", "冰箱"] };
    return null;
  }
  async think() {
    if (!this.s?.view || this.s.mySeat == null || this.busy || this.hold) return;
    const p = this.plan?.(this), c = p === undefined ? this.default() : p;
    if (!c) return;
    this.busy = true;
    await new Promise((ok) => setTimeout(ok, 60 + this.r() * 120));
    if (!this.hold) await this.act(c).catch(() => {});
    this.busy = false;
    if (!this.hold) setTimeout(() => void this.think(), 80);
  }
}
