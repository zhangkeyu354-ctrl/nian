import { useEffect, useRef, useState, type RefObject } from "react";
import { celebrity, guest, objective, staff, type Fxe } from "../../../../packages/grand-hotel/src/engine.ts";
import type { GhSnapshot } from "../../../../packages/grand-hotel/src/protocol.ts";
import { haptic } from "../feel/index.ts";
import { cue } from "./sfx.ts";

export interface Banner { id: number; title: string; text: string; seat: number }
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** 把一个东西从一处飞到另一处。只动 transform 和 opacity。 */
function fly(root: HTMLElement, from: Element | null, to: Element | null, delay: number, ghost?: HTMLElement) {
  if (!from || !to || calm()) return; const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(); if (!a.width || !b.width) return;
  const g = ghost ?? from.cloneNode(true) as HTMLElement; g.classList.add("gh-ghost"); g.removeAttribute("data-drag");
  Object.assign(g.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px", height: a.height + "px", opacity: "0" }); root.append(g);
  const dx = b.left + b.width / 2 - a.left - a.width / 2, dy = b.top + b.height / 2 - a.top - a.height / 2, k = Math.min(1, Math.max(.35, b.height / a.height));
  const run = g.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${dx * .5}px,${dy * .5 - 26}px) scale(${(1 + k) / 2 + .08})`, opacity: 1, offset: .5 }, { transform: `translate(${dx}px,${dy}px) scale(${k})`, opacity: .15 }], { duration: 460, delay, easing: "cubic-bezier(.3,.1,.3,1)", fill: "backwards" });
  run.onfinish = run.oncancel = () => g.remove();
}
function float(root: HTMLElement, at: Element | null, text: string, tone: string, delay: number) {
  if (!at) return; const r = at.getBoundingClientRect(); if (!r.width) return;
  const n = document.createElement("span"); n.className = "gh-float"; n.dataset.tone = tone; n.textContent = text; Object.assign(n.style, { left: r.left + r.width / 2 + "px", top: (at.hasAttribute("data-seat") ? r.bottom + 22 : r.top + r.height / 2) + "px", opacity: "0" }); root.append(n); // 飘在名牌下面，不挡名字和分数
  const a = n.animate([{ transform: "translate(-50%,-20%) scale(.7)", opacity: 0 }, { transform: "translate(-50%,-70%) scale(1.08)", opacity: 1, offset: .2 }, { transform: "translate(-50%,-90%) scale(1)", opacity: 1, offset: .7 }, { transform: "translate(-50%,-150%)", opacity: 0 }], { duration: 1250, delay, easing: "ease-out", fill: "backwards" });
  a.onfinish = a.oncancel = () => n.remove();
}
const NAME: Record<string, string> = { S: "馅饼", C: "蛋糕", W: "红酒", K: "咖啡", H: "香槟" };

/** 每次收到新局面，把刚发生的事演一遍。 */
export function useStage(root: RefObject<HTMLElement | null>, snap: GhSnapshot, me: number) {
  const seen = useRef(snap.version + ":" + snap.match), turn = useRef(""), [banner, setBanner] = useState<Banner | null>(null), [rolling, setRolling] = useState(0), queue = useRef<Banner[]>([]), id = useRef(1);
  useEffect(() => { if (!banner) return; const t = setTimeout(() => { const next = queue.current.shift() ?? null; setBanner(next); }, 1500); return () => clearTimeout(t); }, [banner]);
  useEffect(() => {
    const s = snap.view, key = snap.version + ":" + snap.match, el = root.current; if (!s || seen.current === key) return; seen.current = key; if (!el) return;
    const say = (title: string, text: string, seat: number) => { const b = { id: id.current++, title, text, seat }; setBanner(old => { if (!old) return b; if (queue.current.length < 3) queue.current.push(b); return old; }); };
    const chip = (p: number) => el.querySelector(`[data-seat="${p}"]`), my = (sel: string, p: number) => p === me ? el.querySelector(sel) ?? chip(p) : chip(p), name = (p: number) => p === me ? "你" : snap.players[p]?.name ?? "";
    const lift: Record<number, number> = {}; const delay = (p: number) => (lift[p] = (lift[p] ?? -1) + 1) * 170;
    s.events.forEach((e: Fxe, i) => {
      const p = e.p, n = Number(e.n ?? 0);
      if (e.t === "roll") { setRolling(x => x + 1); cue("dice"); }
      else if (e.t === "die") { fly(el, el.querySelector(`[data-col="${e.v}"] .gh-die`), chip(p), 0); cue("card"); }
      else if (e.t === "money") { float(el, my('[data-res="money"]', p), (n > 0 ? "+" : "−") + Math.abs(n) + " 克朗", n > 0 ? "coin" : "loss", delay(p)); if (n > 0) cue("coin"); }
      else if (e.t === "vp") float(el, chip(p), (n > 0 ? "+" : "−") + Math.abs(n) + " 分", n > 0 ? "vp" : "loss", delay(p));
      else if (e.t === "emperor") float(el, my('[data-res="emperor"]', p), "皇帝 " + (n > 0 ? "+" : "−") + Math.abs(n), n > 0 ? "emperor" : "loss", delay(p));
      else if (e.t === "items") { const got = Object.entries(e.items as Record<string, number>).filter(([, x]) => x); if (p !== me) float(el, chip(p), got.map(([k, x]) => NAME[k] + "×" + x).join(" "), "item", delay(p)); cue("plate"); }
      else if (e.t === "draw") float(el, my('[data-res="hand"]', p), "抽 " + n + " 张", "item", delay(p));
      else if (e.t === "guest") { const from = el.querySelector(`[data-slot="${e.slot}"]`); const to = el.querySelector(`[data-table="${(s.players[p]?.cafe.length ?? 1) - 1}"]`), face = to?.querySelector(".gh-face"); if (p === me && face) fly(el, from, to, 0, face.cloneNode(true) as HTMLElement); cue("card"); if (p !== me) float(el, chip(p), "接待" + guest(Number(e.id)).name, "item", delay(p)); }
      else if (e.t === "room" || e.t === "demolish") cue("door");
      else if (e.t === "occupy") cue("door");
      else if (e.t === "checkin" || e.t === "ball") { cue("bell"); if (p !== me) float(el, chip(p), guest(Number(e.id)).name + (e.t === "ball" ? "去舞厅" : "入住"), "item", delay(p)); }
      else if (e.t === "hire") { if (p !== me) float(el, chip(p), "雇了" + staff(Number(e.id)).name, "item", delay(p)); cue("card"); }
      else if (e.t === "group") say("住满一组", `${name(p)}拿到住满奖励`, p);
      else if (e.t === "goal") { say(`完成目标 +${n} 分`, `${name(p)}：${objective(String(e.id)).text}`, p); cue("fanfare"); }
      else if (e.t === "celeb") say("请来" + celebrity(String(e.id)).name, `${name(p)}本轮：${celebrity(String(e.id)).text}`, p);
      else if (e.t === "key") say("拿走万能钥匙", `${name(p)}下一轮先手`, p);
      else if (e.t === "round" && n > 1) say(`第 ${n} 轮`, `${name(s.start)}先手`, s.start);
      else if (e.t === "pass") float(el, chip(p), "先过", "item", i * 80);
      else if (e.t === "over") cue("fanfare");
    });
    const now = s.phase === "turn" && s.actor === me ? `${snap.match}:${s.round}:${s.players[me]?.dice.length}:${s.players[me]?.passed}` : "";
    if (now && turn.current === "") { cue("turn"); haptic("turn"); } turn.current = now;
  }, [snap]);
  return { banner, rolling };
}
