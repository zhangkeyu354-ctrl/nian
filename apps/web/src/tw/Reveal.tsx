/** 揭晓：先把没人撞上的一起亮出来，再一组一组亮撞上的，烂苹果压轴。每步多久在 packages/twins/src/show.ts。 */
import { useEffect, useRef, useState } from "react";
import type { Fx } from "../dd/fx.ts";
import { OPEN_MS, MEET_MS, soloAt, stampAt, stepStart, stepCount, whoAt } from "../../../../packages/twins/src/show.ts";
import { Duo, Face, Pic, YARN, art, css, pack, useBox, type Room, type View } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";

type Entry = View["entries"][number];
interface Rev { from: number; cur: Entry[]; live: boolean; scored: boolean; hold: number[]; gain: number[] }

/** 眼下亮到哪一步；分数等章盖下来才加 */
export function useReveal(v: View, live: boolean, me: number): Rev {
  const on = v.phase === "REVEAL", shown = on ? v.revealIndex : 0, from = stepStart(v.entries, shown), cur = v.entries.slice(from, shown);
  const key = on ? v.round + ":" + shown : "", [scoredKey, setScored] = useState("");
  const scored = !live || scoredKey === key, hit = cur[0]?.points ? cur[0] : null;
  useEffect(() => {
    if (!on || !live) return;
    const ts: ReturnType<typeof setTimeout>[] = [], at = (ms: number, f: () => void) => ts.push(setTimeout(f, ms));
    if (!shown) cue("hush");
    else if (hit) {
      at(MEET_MS - 60, () => cue(hit.kind === "apple" ? "rotten" : "meet"));
      hit.seats.forEach((_, k) => at(whoAt(k), () => cue("who", k)));
      at(stampAt(hit.seats.length), () => { setScored(key); cue("stamp", hit.seats.length); if (hit.seats.includes(me)) buzz([20, 40, 30]); });
    } else { cur.forEach((_, k) => at(soloAt(k, cur.length), () => cue("solo", k))); setScored(key); }
    return () => ts.forEach(clearTimeout);
  }, [key]);
  const part = v.players.map((_, i) => (hit?.seats.includes(i) ? hit.points : 0)), zero = part.map(() => 0);
  return { from, cur, live, scored, hold: on && !scored ? part : zero, gain: on && scored && hit ? part : zero };
}

export function Reveal({ room, v, me, host, names, rev, fx }: { room: Room; v: View; me: number; host: boolean; names: string[]; rev: Rev; fx: React.RefObject<Fx | null> }) {
  const { cur, from, live, scored } = rev, hit = cur[0]?.points ? cur[0] : null;
  const step = v.revealIndex ? stepCount(v.entries) : 0, past = v.entries.slice(0, from).filter((e) => e.points).reverse();
  const stamp = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!hit || !live || !scored) return;
    const p = fx.current?.at(stamp.current);
    if (p) { fx.current!.ring(p.x, p.y, 120, "#ffd978"); fx.current!.burst("paper", p.x, p.y, { count: 8 + hit.seats.length * 7, colors: YARN, speed: 280 + hit.seats.length * 40, size: 9, life: 1400 }); }
    hit.seats.forEach((i) => { const q = fx.current?.at(document.querySelector(`.tw-people [data-seat="${i}"]`)); if (q) fx.current!.burst("star", q.x, q.y, { count: 6, colors: ["#ffd978", "#fff"], speed: 130, size: 6, life: 600 }); });
  }, [scored, v.revealIndex]);
  return (
    <section className={"tw-stage tw-reveal" + (live ? " live" : "")}>
      <div className="tw-main">
        <div className="tw-steps" role="progressbar" aria-label="揭晓进度" aria-valuenow={step} aria-valuemax={v.stepCount}>{Array.from({ length: v.stepCount }, (_, i) => <i key={i} className={i < step ? "on" : ""} />)}</div>
        <div className="tw-spot" key={v.revealIndex}>
          {!cur.length ? <Gather v={v} /> : hit ? <Hit e={hit} v={v} me={me} names={names} stamp={stamp} /> : <Solos list={cur} v={v} me={me} names={names} />}
        </div>
        <div className="tw-past" aria-label="已经亮出的">
          {past.map((e, i) => <span key={past.length - i} className={"tw-pastone" + (e.seats.includes(me) ? " mine" : "")}><Duo ids={e.slots.map((x) => v.slots[x])} color={e.kind === "apple" ? "#d9503a" : "#e7a92f"} /><b>+{e.points}</b></span>)}
        </div>
      </div>
      <div className="tw-dock">
        {host ? (
          <>
            <button className="tw-secondary" disabled={room.pending} onClick={() => room.act({ type: "REVEAL_ALL" })}>跳到本轮结算</button>
            <button className="tw-primary" disabled={room.pending} onClick={() => room.act({ type: "REVEAL_NEXT" })}>{v.revealIndex >= v.entryCount ? "看本轮结算" : "下一组"}</button>
          </>
        ) : <p className="tw-wait">会自动往下亮，房主也能点快一点</p>}
      </div>
    </section>
  );
}

function Gather({ v }: { v: View }) {
  return (
    <div className="tw-gather" style={css({ "--open": OPEN_MS + "ms" })}>
      <div>{v.slots.map((id, i) => <span key={id} style={css({ "--i": i, "--a": i * 32.7 + "deg", "--r": ((i * 47) % 40) - 20 + "deg" })}><Pic id={id} /></span>)}</div>
      <h2>谁和你想到一块去了？</h2>
    </div>
  );
}

function Solos({ list, v, me, names }: { list: Entry[]; v: View; me: number; names: string[] }) {
  const [ref, box] = useBox<HTMLDivElement>(), apple = list[0].kind === "apple", ratio = apple ? 1.6 : 2.6, fit = pack(list.length, box.w, box.h, 8, ratio, apple ? 170 : 250);
  return (
    <div className="tw-solos">
      <h2>{apple ? "孤零零的烂苹果" : "独一份的脑洞"}<small>{apple ? "没人和你留同一张，0 分" : `${list.length} 对没人撞上，0 分。快说说为什么`}</small></h2>
      <div ref={ref} className="tw-fit">
        <ul style={css({ "--w": fit.w + "px", "--h": fit.w / ratio + "px", "--cols": fit.cols })}>
          {list.map((e, k) => (
            <li key={k} className={e.seats.includes(me) ? "mine" : ""} style={{ animationDelay: soloAt(k, list.length) + "ms" }}>
              {e.slots.map((x) => <Pic key={x} id={v.slots[x]} />)}<span className="tw-solo-who"><Face i={e.seats[0]} name={v.players[e.seats[0]].name} small />{fit.w / ratio > 62 && names[e.seats[0]]}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Hit({ e, v, me, names, stamp }: { e: Entry; v: View; me: number; names: string[]; stamp: React.RefObject<HTMLDivElement | null> }) {
  const n = e.seats.length, all = n === v.players.length, apple = e.kind === "apple", mine = e.seats.includes(me);
  return (
    <div className={"tw-hit" + (apple ? " apple" : "") + (mine ? " mine" : "")}>
      <div className="tw-hit-pics">
        {e.slots.map((x) => <span key={x} className="tw-photo"><Pic id={v.slots[x]} eager /><b className="tw-num">{x + 1}</b></span>)}
        {apple ? <img className="tw-hit-apple" src={art("apple")} alt="" /> : <svg className="tw-knot" viewBox="0 0 120 60" aria-hidden="true">
          <path className="sh" pathLength={100} d="M4 30C30 16 46 40 60 30C36 2 30 34 60 30C84 2 92 34 60 30C76 40 92 18 116 30" /><path className="ln" pathLength={100} d="M4 30C30 16 46 40 60 30C36 2 30 34 60 30C84 2 92 34 60 30C76 40 92 18 116 30" />
        </svg>}
      </div>
      <ul className={"tw-hit-who" + (n > 4 ? " many" : "")}>{e.seats.map((i, k) => <li key={i} className={i === me ? "me" : ""} style={{ animationDelay: whoAt(k) + "ms" }}><Face i={i} name={v.players[i].name} /><span>{names[i]}</span></li>)}</ul>
      <div ref={stamp} className="tw-stamp" style={{ animationDelay: stampAt(n) + "ms" }}>
        <b>{all ? "全员" : `${n} 人`}{apple ? "留了同一个烂苹果" : "想到一起"}</b>
        <em>{apple ? `翻倍，每人 +${e.points}` : `每人 +${e.points}`}</em>
      </div>
    </div>
  );
}
