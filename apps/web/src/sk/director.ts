/** 骷髅王的演出导演：发牌、亮注、出牌、收墩。只读公开信息，只改显示。 */
import { CARDS, SUIT_NAME, resolveTrick, type Played, type SKView, type TrickResult } from "../../../../packages/skull-king/src/index.ts";
import { DEAL_MS, REVEAL_MS, cutIn, playMs, trickMs } from "../../../../packages/skull-king/src/show.ts";
import { Fx, art, reducedMotion } from "./fx.ts";
import { skSound } from "./sfx.ts";
import type { Director } from "./stage.ts";

export type Caption = { text: string; tone?: "gold" | "bad" | "sea" } | null;
export type Cut = { kind: "king" | "mermaid"; title: string; pts: number } | null;
export interface Hooks {
  caption: (c: Caption) => void;
  cut: (c: Cut) => void;
  yo: (step: number) => void;
  name: (seat: number) => string;
  me: () => number;
}

export function makeDirector(root: () => HTMLElement | null, fx: () => Fx | null, h: Hooks): Director & { skip: () => void; chip: () => void } {
  let speed = 1, rushing = false, live = new Set<Animation>(), timers = new Set<() => void>(), gen = 0;
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => root()?.querySelector<T>(q) ?? null;
  const setSpeed = (s: number) => { speed = s; const f = fx(); if (f) f.speed = s; for (const a of live) a.playbackRate = s; };
  /** 等一会儿；点一下桌面会加速，剩下的时间也跟着变短 */
  const wait = (ms: number) => new Promise<void>((ok) => {
    const g = gen; let left = ms, last = performance.now(), id = 0;
    const end = () => { clearTimeout(id); timers.delete(end); ok(); };
    const step = () => { const now = performance.now(); left -= (now - last) * speed; last = now; if (left <= 0 || g !== gen) end(); else id = window.setTimeout(step, Math.min(60, left / speed)); };
    timers.add(end); step();
  });
  const anim = (el: Element | null, k: Keyframe[], o: KeyframeAnimationOptions) => {
    if (!el) return null;
    const a = el.animate(k, o); a.playbackRate = speed; live.add(a); const off = () => live.delete(a); a.onfinish = off; a.oncancel = off; return a;
  };
  /** 元素中心，相对牌桌 */
  const at = (el: Element | null) => { const r = el?.getBoundingClientRect(), o = root()?.getBoundingClientRect(); return r && o ? { x: r.left + r.width / 2 - o.left, y: r.top + r.height / 2 - o.top, w: r.width, h: r.height } : null; };
  const card = (id: number) => $(`.skt-slot [data-testid="sk-card-${id}"]`);
  const seat = (s: number) => $(`[data-seat="${s}"]`);
  const shake = (px: number, ms = 360) => anim($(".skt-shake"), [0, 1, -0.8, 0.55, -0.35, 0.18, 0].map((v, i) => ({ transform: `translate(${v * px}px, ${v * px * (i % 2 ? 0.7 : -0.6)}px)` })), { duration: ms, easing: "ease-out" });
  const flash = (c: string, ms = 520, peaks = [0, 1, 0.2, 0.8, 0]) => { const el = $(".skt-flash"); if (el) el.style.background = c; anim(el, peaks.map((o) => ({ opacity: o })), { duration: ms }); };
  /** 灯火：dim 把全场压暗，只留桌面中间 */
  const mood = (m: string) => { const r = root(); if (r) r.dataset.mood = m; };
  /** 这一墩正被收走：皇冠先藏起来，下一张牌落桌再放出来 */
  const sweep = (on: boolean) => root()?.toggleAttribute("data-sweep", on);
  const flare = () => anim($(".skt-planks .glow"), [{ opacity: 0.85 }, { opacity: 1.0, filter: "brightness(1.7)", offset: 0.25 }, { opacity: 0.85 }], { duration: 700 });

  const land = (p: Played) => {
    const c = at(card(p.id)), f = fx(), d = CARDS[p.id]; if (!c || !f) return;
    const { x, y, w } = c;
    skSound("place"); f.dust(x, y + c.h / 2, w);
    if (d.kind === "suit") { if (d.suit === "black") f.smoke(x, y, 9, "#0c0a12", w * 0.55, 90); if (d.n === 14) { f.sparks(x, y, 20, "#ffe08a", 340); f.ring(x, y, w * 1.1); skSound("coin", 4); } return; }
    if (d.kind === "escape" || (d.kind === "tigress" && p.as === "escape")) { f.smoke(x, y, 13, "#dfeaf2", w * 0.5, 130); skSound("puff"); return; }
    if (d.kind === "loot") { f.coins(x, y, 12, 420); skSound("coins"); return; }
    if (d.kind === "pirate") { f.slash(x, y, w * 3.1, -0.62); f.slash(x, y, w * 2.6, -2.45, "#ffcf9a", 0.09); f.sparks(x, y, 24, "#ffb45e", 460); shake(5); skSound("slash"); return; }
    if (d.kind === "tigress") { for (let i = 0; i < 3; i++) f.slash(x + (i - 1) * w * 0.34, y, w * 2.3, -1.15, "#ff9a3c", i * 0.055, 0.06); f.embers(x, y, 18, "#ff9a3c", w * 0.5); shake(6); skSound("claw"); return; }
    if (d.kind === "mermaid") { f.glow(x, y, w * 2.2, "#4fe0d2", 0.95); f.ring(x, y, w * 1.5, "#8ff5e6", 0.7); f.ring(x, y, w * 2.2, "#ffe3a3", 0.95); f.notes(x, y - c.h * 0.3, 7); skSound("siren"); return; }
    if (d.kind === "king") {
      const o = at($(".skt-felt")); flash("radial-gradient(ellipse at 50% 20%, #d5fff0, #35d6a4 45%, #0b5a4c)"); f.bolt((o?.x ?? x) + w, 0, x, y - c.h * 0.3); f.bolt(x - w * 2, 0, x, y - c.h * 0.3);
      f.glow(x, y, w * 3.2, "#3dffb0", 1.3); f.ring(x, y, w * 2.4, "#6dffc6", 0.8); f.embers(x, y + c.h * 0.3, 60, "#4dffb4", w * 0.9, 260); f.sparks(x, y, 30, "#b8ffe2", 560); shake(12, 560); skSound("thunder"); return;
    }
    if (d.kind === "kraken") { const o = at($(".skt-frame")); if (o) { const bx = Math.min(f.w + 20, o.x + o.w * 0.75), by = f.h + 20; f.tentacle({ x: bx, y: by, dir: Math.atan2(y - by, x - bx), len: Math.hypot(x - bx, y - by) * 1.12, side: -1, sec: 1.25 }); f.splash(bx - 20, f.h, 26, 620, 30); } shake(8, 700); skSound("deep"); return; }
    if (d.kind === "whale") { f.splash(x, y, 54, 620, w * 0.5); f.ring(x, y, w * 1.8, "#c8fff5", 0.8); shake(6); skSound("splash"); skSound("whale"); }
  };

  const lift = async (r: TrickResult) => {
    const w = card(r.winCard!), c = at(w), f = fx(); if (!c || !w || !f) return;
    w.closest<HTMLElement>(".skt-slot")!.style.zIndex = "8";
    for (const p of r.cards) if (p.id !== r.winCard) anim(card(p.id), [{ filter: "none" }, { filter: "brightness(.55) saturate(.7)" }], { duration: 240, fill: "forwards" });
    anim(w, [{ transform: "none" }, { transform: "translateY(-10px) scale(1.17)" }], { duration: 300, fill: "forwards", easing: "cubic-bezier(.2,1.5,.4,1)" });
    f.glow(c.x, c.y, c.w * 1.9, "#ffce6b", 1.0); f.ring(c.x, c.y, c.w * 1.35);
  };
  /** 整墩收拢成一叠，飞到赢家的牌子上 */
  const gather = async (r: TrickResult, v: SKView) => {
    sweep(true);
    const f = fx(), to = at(seat(r.winner!)), hub = at(card(r.winCard!)); if (!f || !to || !hub) return;
    skSound("gather");
    const cards = r.cards.filter((p) => card(p.id) && !(r.destroyed && CARDS[p.id].kind !== "suit"));
    cards.forEach((p, i) => {
      const el = card(p.id)!, c = at(el)!, top = p.id === r.winCard, rot = top ? 0 : ((i * 37) % 24) - 12, ex = hub.x - c.x, ey = hub.y - c.y, s = Math.min(0.42, (to.h * 0.9) / c.h);
      const slot = el.closest<HTMLElement>(".skt-slot"); if (slot) slot.style.zIndex = top ? "9" : "7";
      anim(el, [
        { transform: top ? "translateY(-10px) scale(1.17)" : "none" },
        { transform: `translate(${ex}px, ${ey}px) scale(${top ? 1.1 : 1}) rotate(${rot}deg)`, filter: "none", offset: 0.4, easing: "cubic-bezier(.5,0,.8,.5)" },
        { transform: `translate(${to.x - c.x}px, ${to.y - c.y}px) scale(${s}) rotate(${rot + 14}deg)`, filter: "none", opacity: 1, offset: 0.94 },
        { transform: `translate(${to.x - c.x}px, ${to.y - c.y}px) scale(${s * 0.5})`, opacity: 0 },
      ], { duration: 720, fill: "forwards", easing: "cubic-bezier(.3,0,.3,1)" });
    });
    await wait(640);
    // 吃到想要的一墩是金币，吃多了是一声闷响
    const pl = v.players[r.winner!], won = v.tricks.slice(0, r.no).filter((t) => t.winner === r.winner).length, over = !!pl && won > (pl.bid ?? 0);
    anim(seat(r.winner!), [{ transform: "none" }, { transform: "scale(1.09)" }, { transform: "none" }], { duration: 300 });
    if (over) { f.smoke(to.x, to.y, 8, "#5a1a14", 30, 90); f.sparks(to.x, to.y, 10, "#ff7a5a", 220); } else { f.coins(to.x, to.y, r.winner === h.me() ? 16 : 7, r.winner === h.me() ? 460 : 300); f.sparks(to.x, to.y, 14); }
    if (r.winner === h.me()) skSound(over ? "over" : "won"); else skSound("coin", 2);
  };
  const bonusText = (r: TrickResult) => r.bonus.map((b) => `${b.label} +${b.pts}`).join(" · ");

  return {
    ready: () => !reducedMotion() && !document.hidden && !!root() && !!fx(),
    skip: () => { if (live.size || timers.size) setSpeed(4); },
    chip: () => { const m = $(".skt-crown"), c = at(m), f = fx(); if (c && f && live.size + timers.size) { f.sparks(c.x, c.y, 7, "#ffe08a", 160); skSound("lead"); } },
    rush: (on) => { rushing = on; setSpeed(on ? 2.4 : 1); },
    reset: () => { gen++; for (const t of [...timers]) t(); for (const a of [...live]) a.cancel(); live = new Set(); fx()?.clear(); mood(""); sweep(false); h.caption(null); h.cut(null); h.yo(-1); },
    from: (p) => (p.seat === h.me() ? $(`[data-testid="sk-hand"] [data-testid="sk-card-${p.id}"]`) : seat(p.seat)?.querySelector(".skt-flag") ?? seat(p.seat))?.getBoundingClientRect() ?? null,
    async deal() {
      setSpeed(rushing ? 2.4 : 1); art("tentacle"); art("whale"); h.caption(null); mood("");
      const o = at($(".skt-frame")), cs = Array.from(root()?.querySelectorAll<HTMLElement>('[data-testid="sk-hand"] .sk-card') ?? []); if (!o) return;
      const gap = Math.min(70, 420 / Math.max(1, cs.length));
      cs.forEach((el, i) => { const c = at(el)!; anim(el, [{ transform: `translate(${o.x - c.x}px, ${o.y - c.y}px) scale(.5) rotate(${200 - i * 12}deg)`, opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: "translateY(-10px) rotate(-2deg)", offset: 0.82 }, { transform: "none" }], { duration: 440, delay: i * gap, fill: "backwards", easing: "cubic-bezier(.2,.7,.3,1)" }); void wait(i * gap).then(() => skSound("deal")); });
      await wait(Math.max(DEAL_MS - 200, cs.length * gap + 420)); setSpeed(1);
    },
    async reveal() {
      setSpeed(rushing ? 2.4 : 1); mood("dim");
      // 三拳砸桌：哟——嗬——嗬！第三下大家的下注一起亮出来
      for (let i = 0; i < 3; i++) {
        h.yo(i); await wait(230);
        const o = at($(".skt-frame"));
        if (o) { fx()?.dust(o.x - o.w * 0.26, o.y + o.h * 0.22, 60); fx()?.dust(o.x + o.w * 0.26, o.y + o.h * 0.22, 60); if (i === 2) fx()?.ring(o.x, o.y, o.w * 0.6, "#ffd98a", 0.7); }
        anim($(".skt-frame"), [{ transform: "none" }, { transform: `translateY(${7 + i * 3}px) scale(.985)`, offset: 0.2 }, { transform: "none" }], { duration: 260 });
        shake(4 + i * 4, 300); skSound("drum", i); skSound("yo", i); flare(); await wait(i < 2 ? 260 : 120);
      }
      const seats = Array.from(root()?.querySelectorAll<HTMLElement>("[data-seat] .skt-bid") ?? []);
      seats.forEach((el, i) => { anim(el, [{ transform: "scale(3.2) rotate(-24deg)", opacity: 0 }, { transform: "scale(.88)", opacity: 1, offset: 0.7 }, { transform: "none" }], { duration: 300, delay: i * 90, fill: "backwards", easing: "cubic-bezier(.4,0,.6,1)" }); void wait(i * 90 + 200).then(() => { const c = at(el); if (c) fx()?.sparks(c.x, c.y, 9, "#ffd98a", 200); skSound("chip", i); }); });
      await wait(REVEAL_MS - 1450); h.yo(-1); mood(""); setSpeed(1);
    },
    async play(p, from, trick) {
      const el = card(p.id), o = root()?.getBoundingClientRect(); if (!el || !o) return;
      const f = fx(), c = el.getBoundingClientRect(), mine = p.seat === h.me(), big = playMs(p) > 900; sweep(false);
      if (big) mood("dim");
      if (from) {
        const dx = from.left + from.width / 2 - c.left - c.width / 2, dy = from.top + from.height / 2 - c.top - c.height / 2, s = mine ? from.width / c.width : 0.32, up = mine ? 22 : 40, N = 10;
        const k: Keyframe[] = []; for (let i = 0; i <= N; i++) { const u = i / N, e = 1 - (1 - u) ** 2.2, l = Math.sin(Math.PI * u); k.push({ offset: u, transform: `translate(${dx * (1 - e)}px, ${dy * (1 - e) - up * l}px) perspective(700px) rotateY(${mine ? 0 : 180 * (1 - Math.min(1, u * 1.35))}deg) rotate(${(1 - e) * (mine ? -6 : 24)}deg) scale(${(s + (1 - s) * e) * (1 + (big ? 0.34 : 0.14) * l)})` }); }
        const slot = el.closest<HTMLElement>(".skt-slot"); if (slot) slot.style.zIndex = "12";
        // 别人的牌先是牌背，翻过来才看见是什么
        if (!mine) { const b = document.createElement("i"); b.className = "skt-back"; el.appendChild(b); const a = anim(b, [{ opacity: 1 }, { opacity: 1, offset: 0.37 }, { opacity: 0, offset: 0.38 }, { opacity: 0 }], { duration: big ? 460 : 360, fill: "forwards" }); if (a) { const off = () => { b.remove(); live.delete(a); }; a.onfinish = off; a.oncancel = off; } else b.remove(); }
        anim(el, k, { duration: big ? 460 : 360 }); skSound("deal");
        await wait(big ? 440 : 340); if (slot) slot.style.zIndex = "";
      }
      land(p);
      // 被压过的那张往下一沉
      if (trick.length && resolveTrick([...trick, p]).winner === p.seat) { const b = resolveTrick(trick).winCard; if (b !== undefined) anim(card(b), [{ transform: "none" }, { transform: `translate(${p.id % 2 ? -5 : 5}px, 6px) rotate(${p.id % 2 ? -7 : 7}deg)`, offset: 0.3 }, { transform: "none" }], { duration: 420 }); }
      await wait(playMs(p) - (big ? 460 : 340)); mood(""); if (f && !rushing) setSpeed(1);
    },
    async trick(r, v) {
      const f = fx(), frame = at($(".skt-frame")); if (!f || !frame) return;
      const T = trickMs(r), who = r.winner === null ? "" : r.winner === h.me() ? "你" : h.name(r.winner), next = r.next === h.me() ? "你" : h.name(r.next);
      const won = `${who}赢下第 ${r.no} 墩`;
      if (r.destroyed) sweep(true);
      if (r.destroyed === "kraken") {
        mood("deep"); h.caption({ text: `克拉肯把这一墩卷进海底，${next}带下一墩`, tone: "sea" }); skSound("deep");
        // 触手从屏幕外面伸进来，左、右、下各一条
        const { x, y, w: W, h: H } = frame, reach = (bx: number, by: number, side: 1 | -1, delay: number, k = 1.42) => f.tentacle({ x: bx, y: by, dir: Math.atan2(y + H * 0.1 - by, x - bx), len: Math.max(330, Math.hypot(x - bx, y - by) * k), side, sec: 2.2, delay });
        reach(-24, y + H * 0.62, -1, 0); reach(f.w + 24, y + H * 0.55, 1, 0.12); reach(x + W * 0.16, f.h + 24, 1, 0.24, 1.25);
        f.splash(x - W * 0.5, y + H * 0.45, 40, 520, 30); f.splash(x + W * 0.5, y + H * 0.45, 40, 520, 30); shake(9, 700); await wait(880);
        shake(14, 600); skSound("splash"); f.smoke(x, y + H * 0.2, 10, "#2a1238", 44, 220);
        await wait(480);
        r.cards.forEach((p, i) => { const c = at(card(p.id)); if (c) anim(card(p.id), [{ transform: "none" }, { transform: `translate(${(x - c.x) * 0.4}px, -14px) rotate(${i % 2 ? 12 : -12}deg)`, offset: 0.25 }, { transform: `translate(${(c.x < x ? x - W * 0.62 : x + W * 0.62) - c.x}px, ${y + H * 0.6 - c.y}px) rotate(${c.x < x ? -140 : 140}deg) scale(.25)`, opacity: 0.2 }], { duration: 640, delay: i * 35, fill: "forwards", easing: "cubic-bezier(.5,0,.9,.6)" }); });
        await wait(T - 1360); mood(""); h.caption(null); return;
      }
      if (r.destroyed === "whale") {
        mood("deep"); h.caption({ text: r.winner === null ? `白鲸把这一墩撞散了，${next}带下一墩` : "白鲸来了！特殊牌全部冲走，只比数字大小", tone: "sea" }); skSound("whale");
        f.whale(frame.y, Math.min(760, Math.max(frame.w * 1.15, 420)), 1.55, () => { shake(16, 700); skSound("splash"); f.splash(frame.x, frame.y + frame.h * 0.2, 90, 760, frame.w * 0.3); });
        await wait(700); f.wave();
        await wait(300);
        r.cards.forEach((p, i) => { if (r.winner === null || CARDS[p.id].kind !== "suit") anim(card(p.id), [{ transform: "none" }, { transform: `translate(${root()!.clientWidth * 0.75}px, ${50 + i * 14}px) rotate(${200 + i * 30}deg)`, opacity: 0 }], { duration: 620, delay: i * 30, fill: "forwards", easing: "cubic-bezier(.4,0,.8,.7)" }); });
        await wait(r.winner === null ? T - 1000 : 900); mood("");
        if (r.winner === null) { h.caption(null); return; }
      }
      sweep(false);
      const cut = cutIn(r), pts = r.bonus.reduce((a, b) => a + b.pts, 0);
      if (cut) {
        const mer = r.bonus.some((b) => b.label.includes("诱捕")), mine = r.bonus.find((b) => b.label.includes("骷髅王"))!;
        mood("dim"); await wait(180); h.cut({ kind: mer ? "mermaid" : "king", title: mer ? "美人鱼迷住了骷髅王" : mine.label, pts: mine.pts });
        if (mer) { skSound("siren"); f.notes(frame.x, frame.y, 12); } else { skSound("thunder"); flash("radial-gradient(ellipse at 50% 20%, #d5fff0, #35d6a4 45%, #0b5a4c)"); f.slash(frame.x, frame.y, frame.w * 0.95, -0.5, "#b8ffe2", 0.35); shake(10, 500); }
        await wait(1750); h.cut(null); mood("");
      }
      h.caption({ text: won + (pts ? ` · ${bonusText(r)}` : ""), tone: "gold" });
      const lost = r.bonus.find((b) => b.label.includes("海盗抓到"));
      await lift(r);
      if (lost) for (const p of r.cards) if (CARDS[p.id].kind === "mermaid") { const c = at(card(p.id)); if (c) { f.slash(c.x, c.y, c.w * 2.8, -0.7, "#ffcf9a"); f.splash(c.x, c.y, 24, 380, 10); skSound("slash"); anim(card(p.id), [{ transform: "none" }, { transform: "rotate(13deg) translateY(8px)" }], { duration: 220, fill: "forwards" }); } }
      if (pts) { const c = at(card(r.winCard!)); if (c) f.coins(c.x, c.y, 14); skSound("coins"); }
      await wait((r.bonus.length ? 1500 : 850) + (cut ? -350 : 0));
      await gather(r, v); await wait(160); h.caption(null);
    },
  };
}
export const mustFollow = (s: keyof typeof SUIT_NAME) => `有${SUIT_NAME[s]}必须先跟${SUIT_NAME[s]}（特殊牌可以随时出）`;
