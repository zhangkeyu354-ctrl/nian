import React, { useEffect, useRef, useState } from "react";
import type { EkView } from "./ek-net.ts";
import { EkCard, title } from "./ek-visual.tsx";
import { playCue, playFxSound } from "../game-sound.ts";

// 对局特效：只看公开信息（弃牌堆顶、牌堆张数、事件、出局名单），比较前后两版画面得出演出。
type Fx =
  | { id: number; kind: "play"; card: string; mine: boolean }
  | { id: number; kind: "draw"; mine: boolean }
  | { id: number; kind: "danger"; who: string; mine: boolean }
  | { id: number; kind: "defuse"; who: string }
  | { id: number; kind: "out"; who: string; mine: boolean }
  | { id: number; kind: "nope" }
  | { id: number; kind: "shuffle" }
  | { id: number; kind: "attack"; who: string; card: string }
  | { id: number; kind: "win"; mine: boolean };

const soundOn = () => {
  try {
    return localStorage.getItem("dp-sound") !== "0";
  } catch {
    return true;
  }
};
const calm = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const ATTACKS = new Set(["pressure", "targeted", "targeted3", "deadAttack", "personal"]);
const SHUFFLES = new Set(["mix", "shuffleNow"]);
const DEFUSED = /化解|复归牌化解|神猫代为化解/;

let seq = 0;
export function EkFx({ v }: { v: EkView }) {
  const prev = useRef<EkView | null>(null);
  const [fx, setFx] = useState<Fx[]>([]);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    const p = prev.current;
    prev.current = v;
    if (!p || p.match !== v.match || !p.info || !v.info) return;
    if (p.version === v.version) return;
    const d = v.info, o = p.info;
    const name = (i: number | null | undefined) => (i == null ? "" : v.seats[i]?.name ?? "");
    const actor = o.actionSeat ?? p.turn;
    const out: Fx[] = [];
    const sound = soundOn();
    if (d.discard && d.discard !== o.discard) {
      out.push({ id: ++seq, kind: "play", card: d.discard, mine: actor === v.me });
      if (SHUFFLES.has(d.discard)) out.push({ id: ++seq, kind: "shuffle" });
      if (ATTACKS.has(d.discard)) out.push({ id: ++seq, kind: "attack", who: name(actor), card: d.discard });
    } else if (d.remaining === o.remaining - 1 && d.prompt !== "danger") {
      out.push({ id: ++seq, kind: "draw", mine: actor === v.me });
    }
    if (d.prompt === "danger" && o.prompt !== "danger" && d.actionSeat != null)
      out.push({ id: ++seq, kind: "danger", who: name(d.actionSeat), mine: d.actionSeat === v.me });
    if (o.prompt === "danger" && d.prompt !== "danger" && DEFUSED.test(d.event))
      out.push({ id: ++seq, kind: "defuse", who: name(o.actionSeat) });
    if (d.reply?.blocked && !o.reply?.blocked) out.push({ id: ++seq, kind: "nope" });
    for (const s of d.removed)
      if (!o.removed.includes(s)) out.push({ id: ++seq, kind: "out", who: name(s), mine: s === v.me });
    if (v.phase === "finished" && p.phase === "playing")
      out.push({ id: ++seq, kind: "win", mine: v.ranking?.[0] === v.me });
    if (!out.length) return;
    // 声音和震动：同一刻只放最重要的一个
    const top = ["win", "out", "danger", "defuse", "nope", "shuffle", "attack", "play", "draw"]
      .find(k => out.some(f => f.kind === k));
    const vib = !!navigator.userActivation?.hasBeenActive;
    if (top === "danger") playCue("danger", sound, vib);
    else if (top === "out") playCue("failure", sound, vib);
    else if (top === "defuse") playCue("success", sound, false);
    else if (top === "win") playCue(out.find(f => f.kind === "win" && f.mine) ? "great_success" : "success", sound, false);
    else if (top === "shuffle") playFxSound("card_shuffle", sound);
    else if (top === "nope") playFxSound("sting_hit", sound);
    else if (top === "draw") playFxSound("card_slide", sound);
    else playFxSound("card_place", sound);
    if (top === "danger" || top === "out") {
      const t = document.querySelector(".ek-table");
      if (t && !calm()) {
        t.classList.remove("ek-shake");
        void (t as HTMLElement).offsetWidth;
        t.classList.add("ek-shake");
      }
    }
    setFx(f => [...f, ...out].slice(-6));
    const ids = new Set(out.map(f => f.id));
    const life = out.some(f => f.kind === "win") ? 2600 : out.some(f => f.kind === "danger" || f.kind === "out") ? 1700 : 1100;
    const t = setTimeout(() => {
      timers.current.delete(t);
      setFx(f => f.filter(x => !ids.has(x.id)));
    }, life);
    timers.current.add(t);
  }, [v]);
  if (!fx.length) return null;
  return (
    <div className="ek-fx" aria-hidden="true">
      {fx.map(f => {
        switch (f.kind) {
          case "play":
            return (
              <div key={f.id} className="ek-fx-fly" data-from={f.mine ? "me" : "them"}>
                <EkCard card={f.card} />
              </div>
            );
          case "draw":
            return (
              <div key={f.id} className="ek-fx-draw" data-to={f.mine ? "me" : "them"}>
                <EkCard card="back" />
              </div>
            );
          case "danger":
            return (
              <div key={f.id} className="ek-fx-alarm">
                <div className="ek-fx-burst" />
                <div className="ek-fx-hazard"><EkCard card="hazard" /></div>
                <b className="ek-fx-banner" data-tone="danger">{f.mine ? "你摸到了炸弹猫！" : f.who + " 摸到了炸弹猫！"}</b>
              </div>
            );
          case "defuse":
            return <b key={f.id} className="ek-fx-banner" data-tone="safe">{f.who} 拆除成功</b>;
          case "out":
            return (
              <div key={f.id} className="ek-fx-alarm">
                <div className="ek-fx-burst" data-big="" />
                <b className="ek-fx-banner" data-tone="danger">{f.mine ? "你被炸出局了" : f.who + " 被炸出局"}</b>
              </div>
            );
          case "nope":
            return <b key={f.id} className="ek-fx-stamp">否决！</b>;
          case "shuffle":
            return <span key={f.id} className="ek-fx-shuffle" />;
          case "attack":
            return <b key={f.id} className="ek-fx-banner" data-tone="attack">{f.who} 发动{title(f.card)}</b>;
          case "win":
            return (
              <div key={f.id} className="ek-fx-confetti" data-mine={f.mine || undefined}>
                {Array.from({ length: 28 }, (_, i) => <i key={i} style={{ "--k": i } as React.CSSProperties} />)}
              </div>
            );
        }
      })}
    </div>
  );
}
