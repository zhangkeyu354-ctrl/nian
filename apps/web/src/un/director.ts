import { drawValue, isWild, type Card, type Color, type UNEvent, type UNView } from "../../../../packages/uno/src/index.ts";
import type { UNRoomSnapshot } from "../../../../packages/shared/src/un-protocol.ts";
import { artFor } from "./cards.tsx";
import { Particles } from "./particles.ts";
import { unPitch, unSound } from "./sfx.ts";
import type { Actor } from "./staged.ts";

/** 灯光、粒子用的颜色（比牌面更亮，像霓虹） */
export const LIGHT: Record<Color, string> = { r: "#ff3b44", y: "#ffd61f", g: "#22e07a", b: "#35a7ff", p: "#ff3fa8", t: "#22e0d2", o: "#ff9a2e", u: "#b066ff" };
const GOLD = ["#ffd861", "#fff3c4", "#ffb52e"];
const FOUR = [LIGHT.r, LIGHT.y, LIGHT.g, LIGHT.b];
const DARK4 = [LIGHT.p, LIGHT.t, LIGHT.o, LIGHT.u];

interface Pt { x: number; y: number; w: number; r: number }
interface Fly { face: Card | null; from: Pt; to: Pt; ms: number; delay?: number; lift?: number; startBack?: boolean; endBack?: boolean; spin?: number; keep?: boolean; fade?: boolean }
type Ev<T extends UNEvent["t"]> = Extract<UNEvent, { t: T }>;

/** 落在弃牌堆上的角度：由牌号决定，飞过去的牌和放好的牌角度一致 */
export const pileTilt = (id: number) => ((id * 47) % 19) - 9;
const TILT = "perspective(900px) rotateX(16deg)";

/** UNO 的演出：飞牌、每种功能牌的效果、灯光调度。所有动画只动位移、旋转、透明度。 */
export class Director implements Actor {
  private fast = false;
  private mine: { id: number; el: HTMLElement; done: Promise<void> } | null = null;
  private live = new Set<Animation>();
  private bits: Particles | null = null;
  private side: "light" | "dark" | null = null;
  /** Flip 的牌背就是另一面，飞出去的暗牌用牌堆顶那张的背面 */
  private back: Card | null = null;
  me = 0;
  constructor(private root: () => HTMLElement | null, private still: boolean) {}

  /* ---------- 基础 ---------- */
  ready() { return !this.still && !document.hidden && !!this.root()?.isConnected; }
  rush(on: boolean) { this.fast = on; }
  private ms(x: number) { return this.fast ? x * 0.5 : x; }
  private q<T extends HTMLElement>(s: string) { return this.root()?.querySelector<T>(s) ?? null; }
  private get fx() { return this.q(".un-fx")!; }
  private get dots() { return (this.bits ??= new Particles(this.q<HTMLCanvasElement>(".un-bits") as unknown as HTMLCanvasElement)); }
  private dress(v: UNView) {
    this.side = v.rules.mode === "flip" ? v.side : null;
    this.back = v.deckBack ? { id: -9, ...v.deckBack } : null;
  }
  private wait(ms: number) { return new Promise<void>((ok) => setTimeout(ok, this.ms(ms))); }
  private anim(el: Element | null, frames: Keyframe[], o: KeyframeAnimationOptions): Promise<void> {
    if (!el) return Promise.resolve();
    const a = el.animate(frames, { fill: "both", easing: "ease-out", ...o });
    this.live.add(a);
    return a.finished.then(() => undefined, () => undefined).then(() => { this.live.delete(a); if (o.fill !== "forwards") a.cancel(); });
  }
  private add(cls: string, html = "", at?: { x: number; y: number }) {
    const el = document.createElement("div");
    el.className = cls;
    el.innerHTML = html;
    if (at) { el.style.left = at.x + "px"; el.style.top = at.y + "px"; }
    this.fx.append(el);
    return el;
  }
  reset() {
    for (const a of this.live) a.cancel();
    this.live.clear();
    this.bits?.stop();
    this.mine = null;
    const r = this.root();
    r?.querySelector(".un-fx")?.replaceChildren();
    r?.querySelectorAll<HTMLElement>(".un-hc.wait").forEach((e) => e.classList.remove("wait"));
  }
  /** 元素中心，相对牌桌 */
  private at(el: Element | null, w?: number): Pt {
    const o = this.root()!.getBoundingClientRect();
    if (!el) return { x: o.width / 2, y: o.height / 2, w: w ?? 60, r: 0 };
    const b = el.getBoundingClientRect();
    return { x: b.left + b.width / 2 - o.left, y: b.top + b.height / 2 - o.top, w: w ?? b.width, r: 0 };
  }
  private seatEl(i: number) { return this.q(i === this.me ? ".un-self" : `[data-seat="${i}"]`); }
  private seat(i: number): Pt { return i === this.me ? { ...this.at(this.q(".un-hand")), w: 60, r: 0 } : this.at(this.q(`[data-seat="${i}"] .un-fan`) ?? this.seatEl(i), 26); }
  private face(i: number): Pt { return this.at(i === this.me ? this.q(".un-self") : this.q(`[data-seat="${i}"] .un-avatar`), 44); }
  private get deckAt(): Pt { return this.at(this.q(".un-deck-top"), this.q(".un-deck-top")?.offsetWidth); }
  private pileAt(id = 0): Pt { const p = this.q(".un-pile-slot"); return { ...this.at(p, p?.offsetWidth), r: pileTilt(id) }; }

  private cardEl(face: Card | null) {
    const front = artFor(face, this.side), back = this.back ? artFor(this.back, this.side === "light" ? "dark" : "light") : artFor(null);
    const el = this.add("un-fly", `<div><div class="un-fly-turn">${face ? `<img src="${front}" alt="">` : ""}<img class="bk" src="${back}" alt=""></div></div>`);
    return { el, arc: el.firstElementChild as HTMLElement, turn: el.querySelector<HTMLElement>(".un-fly-turn")! };
  }
  /** 飞一张牌：外层走直线，中层起伏，内层翻面，叠出弧线 */
  private async fly(o: Fly) {
    const { el, arc, turn } = this.cardEl(o.face), W = Math.max(o.from.w, o.to.w) || 60, ms = this.ms(o.ms), delay = this.ms(o.delay ?? 0);
    el.style.setProperty("--w", W + "px");
    // 还没轮到飞的先藏着，不然一叠影子糊在牌堆上
    if (delay) { el.style.visibility = "hidden"; setTimeout(() => { el.style.visibility = ""; }, delay); }
    const a0 = o.startBack ? 180 : 0, a1 = o.endBack || !o.face ? 180 : 0;
    const t = (p: Pt) => `translate(${p.x}px,${p.y}px) scale(${p.w / W})`;
    const lift = o.lift ?? -Math.min(90, 26 + Math.hypot(o.to.x - o.from.x, o.to.y - o.from.y) * 0.16);
    const opt = { duration: ms, delay, fill: "both" as const };
    const all = [
      this.hold(el, [{ transform: t(o.from), opacity: 1 }, { transform: t(o.to), opacity: o.fade ? 0 : 1 }], { ...opt, easing: "cubic-bezier(.3,.1,.2,1)" }),
      this.hold(arc, [{ transform: "translateY(0)", easing: "cubic-bezier(.2,.7,.5,1)" }, { transform: `translateY(${lift}px) scale(1.14)`, offset: 0.48, easing: "cubic-bezier(.5,0,.9,.5)" }, { transform: "translateY(0)" }], opt),
      this.hold(turn, [{ transform: `${TILT} rotate(${o.from.r}deg) rotateY(${a0}deg)` }, { transform: `${TILT} rotate(${o.to.r + (o.spin ?? 0)}deg) rotateY(${a1}deg)` }], { ...opt, easing: "cubic-bezier(.35,.1,.25,1)" }),
    ];
    await Promise.all(all);
    if (!o.keep) el.remove();
    return el;
  }
  /** 播完停在最后一帧（元素随后会被移除） */
  private hold(el: Element, frames: Keyframe[], o: KeyframeAnimationOptions) {
    const a = el.animate(frames, o);
    this.live.add(a);
    return a.finished.then(() => undefined, () => undefined).then(() => { this.live.delete(a); });
  }

  /* ---------- 灯光 ---------- */
  /** 灯管猛亮一下 */
  private surge(k = 1) {
    void this.anim(this.q(".un-lamps"), [{ opacity: 1 }, { opacity: 0.35, offset: 0.12 }, { opacity: 1, offset: 0.3 }, { opacity: 0.6, offset: 0.42 }, { opacity: 1 }], { duration: this.ms(420 * k) });
    void this.anim(this.q(".un-bloom"), [{ opacity: 0 }, { opacity: 0.55 * k, offset: 0.25 }, { opacity: 0 }], { duration: this.ms(620 * k) });
  }
  /** 全场压暗，追光打在某处 */
  private spot(p: { x: number; y: number }, tone: "white" | "red" | "gold", hold = 700) {
    const d = this.q(".un-dim"), s = this.add("un-spot " + tone, "", p), ms = this.ms(hold + 420);
    void this.anim(d, [{ opacity: 0 }, { opacity: 1, offset: 0.18 }, { opacity: 1, offset: 0.72 }, { opacity: 0 }], { duration: ms });
    void this.anim(s, [{ opacity: 0, transform: "scale(.5)" }, { opacity: 1, transform: "scale(1)", offset: 0.2 }, { opacity: 1, offset: 0.75 }, { opacity: 0, transform: "scale(1.1)" }], { duration: ms }).then(() => s.remove());
  }
  /** 大字：从远处砸到桌上 */
  private word(text: string, cls = "", hold = 520) {
    const p = this.pileAt(), r = this.root()!.getBoundingClientRect();
    const el = this.add("un-word " + cls, `<b>${text}</b>`, { x: r.width / 2, y: p.y });
    el.style.setProperty("--n", String(text.length));
    const ms = this.ms(hold + 460);
    void this.anim(el, [{ opacity: 0, transform: "translate(-50%,-50%) scale(2.6) rotate(-9deg)" }, { opacity: 1, transform: "translate(-50%,-50%) scale(.94) rotate(-4deg)", offset: 0.2, easing: "ease-out" }, { opacity: 1, transform: "translate(-50%,-50%) scale(1.04) rotate(-4deg)", offset: 0.3 }, { opacity: 1, transform: "translate(-50%,-50%) scale(1) rotate(-4deg)", offset: 0.78 }, { opacity: 0, transform: "translate(-50%,-70%) scale(1.02) rotate(-4deg)" }], { duration: ms, easing: "cubic-bezier(.5,0,.7,1)" }).then(() => el.remove());
  }
  /** 打在某个人身上的小章 */
  private stamp(i: number, text: string, tone: string, hold = 760) {
    const p = this.face(i), el = this.add("un-stamp " + tone, `<b>${text}</b>`, { x: Math.min(Math.max(p.x, 48), this.root()!.clientWidth - 48), y: p.y });
    void this.anim(el, [{ opacity: 0, transform: "scale(2.3) rotate(-14deg)" }, { opacity: 1, transform: "scale(.92) rotate(-5deg)", offset: 0.16 }, { opacity: 1, transform: "scale(1) rotate(-5deg)", offset: 0.26 }, { opacity: 1, transform: "scale(1) rotate(-5deg)", offset: 0.78 }, { opacity: 0, transform: "translateY(-20px) rotate(-5deg)" }], { duration: this.ms(hold + 360) }).then(() => el.remove());
  }
  /** 头像挨了一下（只晃头像，不晃牌） */
  private hit(i: number) {
    void this.anim(this.seatEl(i)?.querySelector(".un-avatar") ?? null, [0, -7, 7, -5, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px) rotate(${x * 1.4}deg)` })), { duration: this.ms(480) });
  }

  /* ---------- 发牌 ---------- */
  async deal(next: UNRoomSnapshot) {
    const v = next.view!, n = v.players.length;
    this.dress(v);
    const cards = [...(this.root()?.querySelectorAll<HTMLElement>(".un-hc") ?? [])];
    cards.forEach((c) => c.classList.add("wait"));
    unSound("shuffle");
    const deck = this.deckAt, jobs: Promise<unknown>[] = [], step = n > 6 ? 26 : 42;
    let at = 0;
    for (let r = 0; r < Math.min(7, cards.length || 7); r++) {
      for (let k = 0; k < n; k++) {
        const i = (v.turn + k) % n, delay = at++ * step;
        if (i === this.me && cards[r]) jobs.push(this.enter(cards[r]!, v.hand, deck, 380, delay));
        else if (r % (n > 5 ? 2 : 1) === 0) jobs.push(this.fly({ face: null, from: deck, to: this.seat(i), ms: 330, delay, startBack: true, fade: true, spin: 180 }));
      }
      setTimeout(() => unSound("draw"), this.ms(r * n * step));
    }
    await Promise.all(jobs);
    this.surge(0.7);
  }
  /** 一张新牌从牌堆飞进我手里的位置，边飞边翻面 */
  private async enter(slot: HTMLElement, hand: Card[], from: Pt, ms: number, delay: number) {
    const card = hand.find((c) => c.id === Number(slot.dataset.cid));
    slot.classList.add("wait");
    const to = this.at(slot.querySelector(".un-card"), slot.offsetWidth);
    to.r = parseFloat(slot.style.getPropertyValue("--r")) || 0;
    if (card) await this.fly({ face: card, from, to, ms, delay, startBack: true });
    slot.classList.remove("wait");
  }

  /* ---------- 我出牌：点下去就飞，不等服务器 ---------- */
  launch(card: Card, el: HTMLElement, v: UNView) {
    if (!this.ready()) return;
    // 刚刷新页面就出牌时还没演过任何一步，要先知道 Flip 现在是哪一面，不然找不到牌面
    this.dress(v);
    const from = this.at(el, el.offsetWidth || 60);
    from.r = parseFloat(el.closest<HTMLElement>(".un-hc")?.style.getPropertyValue("--r") ?? "") || 0;
    unSound("play");
    const holder: { id: number; el: HTMLElement; done: Promise<void> } = { id: card.id, el: this.fx, done: Promise.resolve() };
    this.mine = holder;
    holder.done = this.fly({ face: card, from, to: this.pileAt(card.id), ms: 300, lift: -34, keep: true }).then((x) => { holder.el = x; if (this.mine !== holder) x.remove(); });
  }
  /** 服务器没收：牌退回手里 */
  recall() {
    const m = this.mine;
    this.mine = null;
    if (m) void m.done.then(() => m.el !== this.fx && m.el.remove());
  }

  /* ---------- 一步 ---------- */
  private fresh(old: UNRoomSnapshot, next: UNRoomSnapshot) {
    const last = old.view?.log.at(-1)?.seq ?? 0;
    return next.view!.log.filter((e) => e.seq > last);
  }
  private landed: HTMLElement[] = [];

  async before(old: UNRoomSnapshot, next: UNRoomSnapshot) {
    const v = old.view!, ev = this.fresh(old, next);
    this.dress(v);
    const play = ev.find((e): e is Ev<"play"> => e.t === "play");
    if (play) return this.throwCard(play);
    for (const e of ev) {
      if (e.t === "challenge") await this.challenge(e);
      else if (e.t === "catch") await this.hammer(e);
      else if (e.t === "uno") { this.uno(e.by); await this.wait(260); }
      else if (e.t === "roulette") { this.word("翻 " + e.n + " 张", "c-" + e.color, 700); await this.wait(420); }
      else if (e.t === "draw" && e.by !== this.me) await this.drawTo(e);
      else if (e.t === "draw" && e.why !== "turn") { this.punish(e); await this.wait(200); }
    }
    // 颜色轮盘的翻牌只记在 roulette 事件里
    const spin = ev.find((e): e is Ev<"roulette"> => e.t === "roulette");
    if (spin && spin.by !== this.me) await this.stream(spin.by, spin.n);
  }

  async after(old: UNRoomSnapshot, next: UNRoomSnapshot) {
    const ev = this.fresh(old, next), v = next.view!, ov = old.view!;
    this.landed.splice(0).forEach((e) => e.remove());
    // 我新摸到的牌：从牌堆飞进手里
    const had = new Set(ov.hand.map((c) => c.id));
    const traded = ev.some((e) => e.t === "swap" || e.t === "rotate");
    const flipped = ev.some((e) => e.t === "flip");
    if (!traded && !flipped) {
      const slots = [...(this.root()?.querySelectorAll<HTMLElement>(".un-hc") ?? [])].filter((s) => !had.has(Number(s.dataset.cid)));
      const from = this.deckAt, gap = Math.min(90, 620 / Math.max(1, slots.length));
      slots.forEach((s, i) => { void this.enter(s, v.hand, from, 400, i * gap); setTimeout(() => unSound("draw"), this.ms(i * gap)); });
      if (slots.length > 1) await this.wait(Math.min(700, slots.length * gap));
    }
    this.dress(v);
    const dealt = ev.some((e) => e.t === "play");
    for (const e of ev) {
      if (e.t === "play") await this.impact(e, v.pending);
      else if (e.t === "skip") await this.skip(e);
      else if (e.t === "reverse") await this.reverse();
      else if (e.t === "discardAll") await this.discardAll(e);
      else if (e.t === "swap") await this.swap(e);
      else if (e.t === "rotate") await this.rotate(v.players.map((p, i) => (p.out || p.place !== null ? -1 : i)).filter((i) => i >= 0), e.dir);
      else if (e.t === "flip") await this.flip(e);
      else if (e.t === "finish") await this.finish(e, v.players.length);
      else if (e.t === "out") await this.out(e);
      else if (e.t === "shuffle") { unSound("shuffle"); this.shuffle(); }
      else if (e.t === "draw" && dealt && e.by !== this.me) await this.drawTo(e);
    }
  }

  /* ---------- 出牌 ---------- */
  private async throwCard(e: Ev<"play">) {
    if (e.by === this.me && this.mine?.id === e.card.id) {
      const m = this.mine;
      await m.done;
      this.mine = null;
      this.landed.push(m.el);
    } else {
      const from = e.by === this.me ? this.at(this.q(`[data-cid="${e.card.id}"] .un-card`) ?? this.q(".un-hand"), 60) : this.seat(e.by);
      if (e.jump) this.stamp(e.by, "抢出！", "t-yellow", 420);
      unSound("play");
      const big = e.card.k !== "n";
      this.landed.push(await this.fly({ face: e.card, from, to: this.pileAt(e.card.id), ms: big ? 470 : 400, lift: big ? -96 : undefined, startBack: e.by !== this.me, spin: big ? 360 : 0, keep: true }));
    }
  }
  /** 牌落到桌上：冲击环 + 颜色火花，功能牌各有各的 */
  private async impact(e: Ev<"play">, pending: number) {
    const p = this.pileAt(), c = LIGHT[e.color], k = e.card.k, dv = drawValue(k);
    this.dots.ring(p.x, p.y, p.w * (k === "n" ? 1.0 : 1.7), c, k === "n" ? 420 : 620);
    this.dots.burst("spark", p.x, p.y, { count: k === "n" ? 8 : 22, colors: [c, "#ffffff"], speed: k === "n" ? 220 : 430, size: 6, life: 460, width: p.w, height: p.w });
    if (e.uno) this.uno(e.by);
    if (k === "n") return;
    if (isWild(k)) this.fourColors(e.color, this.side === "dark" ? DARK4 : FOUR);
    if (dv) {
      const level = Math.min(4, Math.floor(pending / 4));
      this.surge(1.2);
      this.word("+" + dv, "plus l" + level, 360 + level * 60);
      this.dots.burst("glow", p.x, p.y, { count: 14 + level * 8, colors: ["#ff5a2a", "#ffd23c", "#ff2f3a"], speed: 260 + level * 60, size: 16, life: 700, gravity: -160 });
      unPitch("stack", Math.min(12, pending));
      return this.wait(420);
    }
    if (k === "wdc") { this.word("抽色", "c-" + e.color); return this.wait(440); }
    if (isWild(k)) { unSound("wild"); return this.wait(360); }
    if (k === "dall") this.surge();
  }
  /** 万能牌：四色光从牌里甩出来，最后只剩选中的颜色铺满全桌 */
  private fourColors(color: Color, set: string[]) {
    const p = this.pileAt(), el = this.add("un-wheel", "<i></i>", p);
    (el.firstElementChild as HTMLElement).style.background = `conic-gradient(${set.map((c, i) => `${c} ${i * 25}% ${i * 25 + 25}%`).join(",")})`;
    void this.anim(el, [{ opacity: 0, transform: "scale(.2) rotate(0)" }, { opacity: 0.95, transform: "scale(1) rotate(200deg)", offset: 0.45 }, { opacity: 0, transform: "scale(2.6) rotate(420deg)" }], { duration: this.ms(720), easing: "cubic-bezier(.2,.6,.4,1)" }).then(() => el.remove());
    for (let i = 0; i < 4; i++) this.dots.burst("glow", p.x, p.y, { count: 6, colors: [set[i]!], speed: 380, angle: (i * Math.PI) / 2 + 0.8, spread: 1.2, size: 18, life: 620, gravity: 0 });
    setTimeout(() => { if (this.ready()) this.dots.ring(p.x, p.y, p.w * 3.4, LIGHT[color], 700); }, this.ms(260));
    this.surge(1.2);
  }

  /* ---------- 摸牌 ---------- */
  private punish(e: Ev<"draw">) {
    this.stamp(e.by, "+" + e.n, "t-red", 620 + Math.min(500, e.n * 50));
    if (e.n >= 4) { this.spot(this.face(e.by), "red", 500 + Math.min(700, e.n * 60)); unSound("penalty"); }
    this.hit(e.by);
  }
  private async drawTo(e: Ev<"draw">) {
    if (e.n <= 0) return;
    if (e.why !== "turn") this.punish(e);
    await this.stream(e.by, e.n);
  }
  /** 牌一张接一张从牌堆飞到某人手里 */
  private async stream(i: number, n: number) {
    const from = this.deckAt, to = this.seat(i), show = Math.min(n, 10), gap = show > 5 ? 62 : 80;
    unSound(n > 1 ? "drawMany" : "draw");
    await Promise.all(Array.from({ length: show }, (_, k) => this.fly({ face: null, from, to: { ...to, x: to.x + ((k * 7) % 13) - 6 }, ms: 330, delay: k * gap, startBack: true, fade: true, spin: 160 })));
  }
  private shuffle() {
    const d = this.q(".un-deck-top");
    void this.anim(d, [{ transform: "none" }, { transform: "translateX(-16px) rotate(-7deg)" }, { transform: "translateX(16px) rotate(7deg)" }, { transform: "translateX(-10px) rotate(-4deg)" }, { transform: "none" }], { duration: this.ms(620) });
  }

  /* ---------- 功能牌 ---------- */
  private async skip(e: Ev<"skip">) {
    unSound("skip");
    if (e.all) { this.word("全员跳过", "", 420); this.surge(); return this.wait(480); }
    const p = this.face(e.by);
    this.spot(p, "red", 380);
    const el = this.add("un-ban", '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="25"/><path d="M15 49 49 15"/></svg>', p);
    void this.anim(el, [{ opacity: 0, transform: "scale(3) rotate(-70deg)" }, { opacity: 1, transform: "scale(.9) rotate(0)", offset: 0.24 }, { opacity: 1, transform: "scale(1)", offset: 0.76 }, { opacity: 0, transform: "scale(.7)" }], { duration: this.ms(860) }).then(() => el.remove());
    this.hit(e.by);
    await this.wait(420);
  }
  private async reverse() {
    unSound("reverse");
    const p = this.pileAt(), el = this.add("un-swirl", '<svg viewBox="0 0 200 200"><path d="M100 22a78 78 0 0 1 78 78l16-3-26 34-26-28 17-1a59 59 0 0 0-59-60z"/><path d="M100 178a78 78 0 0 1-78-78l-16 3 26-34 26 28-17 1a59 59 0 0 0 59 60z"/></svg>', p);
    const cw = this.q(".un-game")?.dataset.dir === "1" ? 1 : -1;
    void this.anim(el, [{ opacity: 0, transform: `scale(${cw * 0.5},.42) rotate(-200deg)` }, { opacity: 1, transform: `scale(${cw},.84) rotate(0)`, offset: 0.4 }, { opacity: 0, transform: `scale(${cw * 1.5},1.26) rotate(200deg)` }], { duration: this.ms(900), easing: "cubic-bezier(.4,.1,.4,1)" }).then(() => el.remove());
    void this.anim(this.q(".un-track"), [{ opacity: 1 }, { opacity: 0, offset: 0.2 }, { opacity: 1, offset: 0.4 }, { opacity: 0.2, offset: 0.55 }, { opacity: 1 }], { duration: this.ms(700) });
    this.surge(0.8);
    await this.wait(460);
  }
  private async challenge(e: Ev<"challenge">) {
    this.spot(this.face(e.target), e.ok ? "red" : "white", 700);
    this.stamp(e.by, "质疑！", "t-yellow", 420);
    await this.wait(420);
    this.word(e.ok ? "抓到了！" : "质疑失败", e.ok ? "gold" : "grey", 520);
    unSound(e.ok ? "caught" : "skip");
    await this.wait(560);
  }
  private async discardAll(e: Ev<"discardAll">) {
    const from = this.seat(e.by), n = Math.min(e.n, 8);
    unSound("drawMany");
    await Promise.all(Array.from({ length: n }, (_, k) => this.fly({ face: null, from, to: this.pileAt(k * 31), ms: 340, delay: k * 55, startBack: true, spin: 300, fade: true })));
    this.stamp(e.by, `甩掉 ${e.n} 张`, "t-dark", 500);
  }
  /** 两叠手牌在空中交错 */
  private async swap(e: Ev<"swap">) {
    unSound("shuffle");
    const a = this.seat(e.by), b = this.seat(e.target);
    this.word("换手牌", "", 420);
    await Promise.all([0, 1, 2, 3, 4].flatMap((k) => [
      this.fly({ face: null, from: a, to: { ...b, r: k * 9 - 18 }, ms: 620, delay: k * 34, startBack: true, lift: -70 }),
      this.fly({ face: null, from: b, to: { ...a, r: k * 9 - 18 }, ms: 620, delay: k * 34, startBack: true, lift: 70 }),
    ]));
  }
  /** 每个人的手牌一起滑给下一位 */
  private async rotate(seats: number[], dir: 1 | -1) {
    unSound("shuffle");
    this.word("全员传牌", "", 420);
    const n = seats.length;
    await Promise.all(seats.flatMap((i, k) => [0, 1, 2].map((j) => this.fly({ face: null, from: this.seat(i), to: this.seat(seats[(k + dir + n) % n]!), ms: 640, delay: j * 40, startBack: true, lift: -20 }))));
  }
  /** Flip 翻转：全场熄灯，整桌翻过去，另一套颜色亮起来 */
  private async flip(e: Ev<"flip">) {
    unSound("shuffle");
    unPitch("whoosh", 0);
    const dim = this.q(".un-black");
    void this.anim(dim, [{ opacity: 0.92 }, { opacity: 0.92, offset: 0.35 }, { opacity: 0 }], { duration: this.ms(1100) });
    this.root()?.querySelectorAll(".un-hc .un-card, .un-pile-slot, .un-deck-top").forEach((c, i) => void this.anim(c, [{ transform: "perspective(700px) rotateY(180deg) scale(.9)" }, { transform: "perspective(700px) rotateY(0) scale(1)" }], { duration: this.ms(560), delay: this.ms(260 + Math.min(i, 14) * 24), fill: "backwards", easing: "cubic-bezier(.3,.7,.3,1)" }));
    this.word(e.side === "dark" ? "翻到暗面！" : "翻回亮面！", e.side === "dark" ? "night" : "gold", 760);
    const p = this.pileAt();
    setTimeout(() => { if (!this.ready()) return; const set = e.side === "dark" ? DARK4 : FOUR; set.forEach((c, i) => this.dots.ring(p.x, p.y, p.w * (1.8 + i * 0.8), c, 700 + i * 90)); }, this.ms(330));
    await this.wait(820);
  }

  /* ---------- UNO、抓人、出完、出局 ---------- */
  private uno(i: number) {
    unSound("uno");
    const p = this.face(i), r = this.root()!, x = Math.min(Math.max(p.x, 84), r.clientWidth - 84), y = Math.max(p.y, 70);
    this.spot(p, "white", 560);
    const el = this.add("un-shout", '<img src="/assets/un/uno-burst.svg" alt="">', { x, y });
    void this.anim(el, [{ opacity: 0, transform: "translate(-50%,-50%) scale(.2) rotate(-24deg)" }, { opacity: 1, transform: "translate(-50%,-50%) scale(1.15) rotate(6deg)", offset: 0.22 }, { opacity: 1, transform: "translate(-50%,-50%) scale(1) rotate(-3deg)", offset: 0.34 }, { opacity: 1, transform: "translate(-50%,-50%) scale(1.03) rotate(2deg)", offset: 0.78 }, { opacity: 0, transform: "translate(-50%,-50%) scale(1.3)" }], { duration: this.ms(1150) }).then(() => el.remove());
    this.dots.burst("confetti", x, y, { count: 26, colors: FOUR, speed: 360, size: 6, life: 900 });
  }
  /** 没喊 UNO：锤子抡下来 */
  private async hammer(e: Ev<"catch">) {
    unSound("caught");
    const p = this.face(e.target), left = p.x < 90;
    this.spot(p, "red", 620);
    const el = this.add("un-hammer-fx", HAMMER, p), s = left ? -1 : 1;
    void this.anim(el, [{ opacity: 0, transform: `scaleX(${s}) translate(34px,-50px) rotate(75deg)` }, { opacity: 1, transform: `scaleX(${s}) translate(26px,-56px) rotate(82deg)`, offset: 0.3, easing: "cubic-bezier(.7,0,1,.6)" }, { opacity: 1, transform: `scaleX(${s}) translate(6px,-22px) rotate(-34deg)`, offset: 0.46 }, { opacity: 1, transform: `scaleX(${s}) translate(8px,-28px) rotate(-22deg)`, offset: 0.56 }, { opacity: 1, transform: `scaleX(${s}) translate(6px,-23px) rotate(-32deg)`, offset: 0.8 }, { opacity: 0, transform: `scaleX(${s}) translate(6px,-23px) rotate(-32deg)` }], { duration: this.ms(860) }).then(() => el.remove());
    await this.wait(390);
    this.hit(e.target);
    this.dots.ring(p.x, p.y, 60, "#ffd23c", 420);
    this.dots.burst("spark", p.x, p.y, { count: 24, colors: ["#ffd23c", "#ffffff", "#ff5a2a"], speed: 460, size: 7, life: 480 });
    this.stamp(e.target, "没喊 UNO！", "t-yellow", 620);
    await this.wait(300);
  }
  /** 全部打完模式：有人出完了 */
  private async finish(e: Ev<"finish">, total: number) {
    const p = this.face(e.by), r = this.root()!;
    unPitch("finish", Math.max(0, 5 - e.place));
    this.spot(p, "gold", 1000);
    this.surge(1.1);
    this.word(e.by === this.me ? `你是第 ${e.place} 名！` : `第 ${e.place} 名`, "gold", 900);
    this.dots.burst("confetti", p.x, p.y, { count: e.place === 1 ? 70 : 40, colors: [...FOUR, ...GOLD], speed: 520, size: 7, life: 1500, spread: 5 });
    this.dots.ring(p.x, p.y, 80, GOLD[0]!, 700);
    if (e.by === this.me) for (const x of [0, r.clientWidth]) this.dots.burst("confetti", x, r.clientHeight * 0.7, { count: 40, colors: FOUR, speed: 760, angle: x ? -2.2 : -0.95, spread: 0.7, size: 8, life: 1700 });
    await this.wait(total > 2 ? 1150 : 700);
  }
  private async out(e: Ev<"out">) {
    const p = this.face(e.by);
    unSound("penalty");
    this.spot(p, "red", 900);
    this.stamp(e.by, "出局", "t-dark", 1000);
    this.hit(e.by);
    this.dots.burst("smoke", p.x, p.y, { count: 14, colors: ["#8a86a8", "#5d5a78"], speed: 90, size: 26, life: 1100 });
    this.dots.burst("shard", p.x, p.y, { count: 22, colors: ["#1a1a1a", "#ed1c24", "#ffde00", "#ffffff"], speed: 420, size: 10, life: 900 });
    await this.wait(900);
  }
  /** 一局结束：赢家头上开花 */
  cheer(i: number) {
    if (!this.ready()) return;
    const p = this.face(i), r = this.root()!;
    this.spot(p, "gold", 1500);
    this.dots.burst("confetti", p.x, p.y, { count: 60, colors: [...FOUR, ...GOLD], speed: 560, size: 7, life: 1700 });
    if (i === this.me) for (const x of [0, r.clientWidth]) this.dots.burst("confetti", x, r.clientHeight * 0.75, { count: 45, colors: FOUR, speed: 820, angle: x ? -2.2 : -0.95, spread: 0.7, size: 8, life: 1900 });
  }
  /** 点了出不了的牌 */
  deny(el: Element | null) {
    if (this.still) return;
    void this.anim(el, [0, -5, 5, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 260 });
  }
}

/** 锤子图标：木柄 + 铁锤头 */
export const HAMMER = '<svg class="un-hammer-icon" viewBox="0 0 64 64" aria-hidden="true"><rect x="29" y="22" width="8" height="38" rx="3" fill="#c98a4b" stroke="#1a1a1a" stroke-width="3"/><rect x="31" y="24" width="2.5" height="33" rx="1.2" fill="#e8b27a"/><rect x="10" y="6" width="44" height="20" rx="5" fill="#9aa3ad" stroke="#1a1a1a" stroke-width="3.5"/><rect x="13" y="9" width="38" height="5" rx="2.5" fill="#d9dee3"/><rect x="6" y="9" width="8" height="14" rx="2.5" fill="#7d8792" stroke="#1a1a1a" stroke-width="3"/><rect x="50" y="9" width="8" height="14" rx="2.5" fill="#7d8792" stroke="#1a1a1a" stroke-width="3"/></svg>';
