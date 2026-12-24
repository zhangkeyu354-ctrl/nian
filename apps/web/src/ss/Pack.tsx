/** 装箱：手牌点一下或拖进箱子，最后一张当贿赂。 */
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Critter } from "./Critter.tsx";
import { Case, A } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";
import { useDrag, type View } from "./stage.ts";
import { limitOf, selectionAfterDrop, type Selection } from "./ui-model.ts";

export function Pack({ v, seat, me, blocked, pending, heads, dock, onSubmit }: { v: View; seat: number; me: View["players"][number]; blocked: boolean; pending: boolean; heads: ReactNode; dock: HTMLElement | null; onSubmit: (luggage: string[], bribe: string) => void }) {
  const need = v.event === "holiday" ? 3 : 2, hand = me.hand ?? [], limit = limitOf(v.event);
  const [pick, setPick] = useState<Selection>({ luggage: [], bribe: "" });
  const of = (id: string) => hand.find((c) => c.id === id)?.bottles ?? 0;
  const put = (id: string, zone: "luggage" | "bribe", at?: number) => {
    let next = selectionAfterDrop(pick, id, zone, need);
    // 拖到已经装好的箱子上：换掉原来那张
    if (next === pick && at !== undefined && pick.luggage[at]) next = { luggage: pick.luggage.map((x, i) => (i === at ? id : x)), bribe: pick.bribe === id ? "" : pick.bribe };
    if (next === pick) { cue("reject"); return; }
    setPick(next); cue("drop"); buzz(10);
  };
  const back = (id: string) => { setPick((p) => ({ luggage: p.luggage.filter((x) => x !== id), bribe: p.bribe === id ? "" : p.bribe })); cue("back"); };
  const drag = useDrag((id, where) => {
    const [zone, at] = where.dataset.drop!.split(":");
    if (zone === "hand") back(id); else put(id, zone as "luggage" | "bribe", at ? Number(at) : undefined);
  }, (id) => {
    if (pick.luggage.includes(id) || pick.bribe === id) back(id);
    else if (pick.luggage.length < need) put(id, "luggage");
    else if (!pick.bribe) put(id, "bribe");
    else cue("reject");
  });
  const sum = pick.luggage.reduce((n, id) => n + of(id), 0), ready = pick.luggage.length === need && !!pick.bribe;
  const say = pick.luggage.length < need ? `挑 ${need} 张装进箱子（${pick.luggage.length}/${need}）` : !pick.bribe ? "再挑 1 张当贿赂" : "都装好了，可以锁箱";
  return <div className="ss-pack">
    <p className="ss-say" key={say} aria-live="polite">{say}</p>
    <div className={`ss-slots n${need}`}>
      <Critter seat={seat} className="ss-self" mood={sum > limit ? "sweat" : ready ? "smug" : "calm"} />
      {Array.from({ length: need }, (_, i) => { const id = pick.luggage[i];
        return <div key={i} className={`ss-slot ${id ? "is-full" : ""} ${pick.luggage.length === i ? "is-next" : ""}`} data-drop={`luggage:${i}`} data-testid={i ? undefined : "ss-drop-luggage"}>
          {id ? <button type="button" aria-label={`第 ${i + 1} 箱，${of(id)} 瓶，点一下拿出来`} disabled={blocked} {...drag(id, !blocked)}><Case open bottles={of(id)} /><i className="ss-count">{of(id)} 瓶</i></button> : <><Case /><span>第 {i + 1} 箱</span></>}
        </div>; })}
      <div className={`ss-slot is-bribe ${pick.bribe ? "is-full" : ""} ${pick.luggage.length === need && !pick.bribe ? "is-next" : ""}`} data-drop="bribe" data-testid="ss-drop-bribe">
        {pick.bribe ? <button type="button" aria-label={`贿赂 ${of(pick.bribe)} 瓶盖，点一下拿回来`} disabled={blocked} {...drag(pick.bribe, !blocked)}><span className="ss-bill"><img src={`${A}cap-1.webp`} alt="" draggable={false} /><b>{of(pick.bribe)}</b></span><i className="ss-count">贿赂 {of(pick.bribe)}</i></button>
          : <><img className="ss-bill-hand" src={`${A}action-bribe.webp`} alt="" draggable={false} /><span>贿赂警长</span></>}
      </div>
    </div>
    <p className={`ss-sum ${pick.luggage.length === need ? (sum > limit ? "is-hot" : "is-ok") : ""}`}>{pick.luggage.length < need ? `合计 ${limit + 1} 瓶起算走私` : sum > limit ? <><b>{sum} 瓶，走私！</b>过关赚 {sum}，被抓归警长</> : <><b>{sum} 瓶，合法</b>过关赚 {sum}，被抓反而得赔款 2</>}</p>
    <div className="ss-hand" data-drop="hand" data-testid="ss-hand" aria-label="你的手牌">
      {hand.map((c) => { const used = pick.luggage.includes(c.id) || pick.bribe === c.id;
        return <button type="button" key={c.id} data-testid={`ss-card-${c.id}`} className={`ss-card ${used ? "is-used" : ""}`} aria-pressed={used} aria-label={`${c.bottles} 瓶`} disabled={blocked} {...drag(c.id, !blocked)}><img src={`${A}card-${c.bottles}.webp`} alt="" draggable={false} /><b>{c.bottles}</b></button>; })}
    </div>
    {dock && createPortal(<>{heads}<button type="button" className="ss-primary" data-testid="ss-submit" disabled={blocked || !ready} onClick={() => onSubmit(pick.luggage, pick.bribe)}>{pending ? "正在锁箱…" : "锁箱出发"}</button></>, dock)}
  </div>;
}
