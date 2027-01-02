import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { bidDraftValue, editBidDraft } from "./money-input.ts";
import { artistOf, TYPE_NAME, typeOf } from "../../../../packages/modern-art/src/data.ts";
import { matches, sellable } from "../../../../packages/modern-art/src/engine.ts";
import type { MoaAction, MoaSnapshot } from "../../../../packages/modern-art/src/protocol.ts";
import { HOW, nameOf, Num, painter, short, useLeft } from "./bits.tsx";
import { Mail } from "./Sealed.tsx";
import { cue } from "./sfx.ts";

/** 数字键盘只修改本地金额，仍须按原来的出价/标价按钮。 */
function MoneyPad({ draft, min, max, remaining, edit, apply, cancel }: {
  draft: string; min: number; max: number; remaining?: number; edit: (key: string) => void; apply: (value: number) => void; cancel: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null), value = bidDraftValue(draft, min, max);
  useEffect(() => { ref.current?.focus(); }, []);
  return <div className="moa-money-layer" onClick={e => { if (e.target === e.currentTarget) cancel(); }}>
    <div ref={ref} role="dialog" aria-modal="true" aria-label="输入金额" className="moa-money-pad" tabIndex={-1} onKeyDown={e => {
      if (/^[0-9]$/.test(e.key) || e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); edit(e.key); }
      else if (e.key === "Tab") {
        const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
        const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if (buttons.length) { e.preventDefault(); buttons[e.shiftKey ? (i <= 0 ? buttons.length - 1 : i - 1) : (i + 1) % buttons.length].focus(); }
      }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); cancel(); }
      else if (e.key === "Enter" && e.target === e.currentTarget) { e.preventDefault(); if (value !== null) apply(value); }
    }}>
      <header><b>输入金额</b>{remaining !== undefined && <span className="moa-money-time" aria-label="剩余秒数">{Math.ceil(remaining / 1000)} 秒</span>}<button type="button" className="moa-money-x" onClick={cancel} aria-label="取消输入">×</button></header>
      <div className="moa-money-display"><output aria-label="输入的金额" aria-live="polite"><Num>{draft || "—"}</Num></output><small>万</small><button type="button" onClick={() => apply(min)}>最低价 {min}</button></div>
      <p className="moa-money-range" data-invalid={value === null || undefined}>可输入 {min}–{max} 万{value === null && draft !== "" ? " · 请修正金额" : ""}</p>
      <div className="moa-money-keys">{["1","2","3","4","5","6","7","8","9","Delete","0","Backspace"].map(k => <button type="button" key={k} aria-label={k === "Delete" ? "清空金额" : k === "Backspace" ? "删除一位" : `数字 ${k}`} onClick={() => edit(k)}>{k === "Delete" ? "清空" : k === "Backspace" ? "⌫" : k}</button>)}</div>
      <button className="moa-money-ok" type="button" disabled={value === null} onClick={() => { if (value !== null) apply(value); }}>确定金额</button>
    </div>
  </div>;
}
/** 出价用的步进器：保留快捷加减、按住连加和滑条；点金额用数字键盘。 */
export function Money({ min, max, start, go, label, no, busy, fast, remaining }: { fast?: boolean; min: number; max: number; start: number; go: (n: number) => void; label: (n: number) => ReactNode; no?: ReactNode; busy: boolean; remaining?: number }) {
  const [raw, set] = useState(start), [draft, setDraft] = useState<string | null>(null), replace = useRef(false), trigger = useRef<HTMLButtonElement>(null);
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined), now = useRef(raw), n = Math.min(max, Math.max(min, raw)); now.current = n;
  useEffect(() => () => clearTimeout(hold.current), []);
  const stop = () => clearTimeout(hold.current);
  const add = (d: number) => { const x = Math.min(max, Math.max(min, now.current + d)); if (x === now.current) return false; now.current = x; set(x); cue("tick", 0, .8 + x / 160); return d > 0 ? x < max : x > min; };
  const press = (d: number) => { stop(); if (!add(d)) return; let gap = 320; const more = () => { if (add(d)) { gap = Math.max(40, gap * .8); hold.current = setTimeout(more, gap); } }; hold.current = setTimeout(more, gap); };
  const key = (d: number) => ({ onPointerDown: () => press(d), onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop, onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(), onKeyDown: (e: { key: string; preventDefault(): void }) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); add(d); } } });
  const show = () => { stop(); replace.current = true; setDraft(String(n)); cue("tap"); };
  const close = () => { setDraft(null); replace.current = false; trigger.current?.focus(); };
  const edit = (k: string) => { const first = replace.current; replace.current = false; setDraft(d => editBidDraft(d ?? String(n), k, first)); cue("tick"); };
  const apply = (v: number) => { if (bidDraftValue(String(v), min, max) === null) return; now.current = v; set(v); close(); cue("tap"); };
  const root = draft !== null ? trigger.current?.closest(".moa-app") : null;
  return <><div className="st">{!fast && <button type="button" className="ten" aria-label="减十万" disabled={n <= min || busy} {...key(-10)}>−10</button>}<button type="button" aria-label="减一万" disabled={n <= min || busy} {...key(-1)}>−</button><button ref={trigger} type="button" className="moa-money-edit" data-testid="moa-money-edit" data-wide={n >= 1000 || undefined} aria-label={`输入金额，当前 ${n} 万`} aria-haspopup="dialog" aria-expanded={draft !== null} disabled={busy} onClick={show}><Num>{n}</Num><small>键盘</small></button><button type="button" aria-label="加一万" disabled={n >= max || busy} {...key(1)}>+</button>{!fast && <button type="button" className="ten" aria-label="加十万" disabled={n >= max || busy} {...key(10)}>+10</button>}</div>
    {fast ? <div className="qk">{[5, 10, 20].map(d => <button type="button" key={d} aria-label={`加${d}万`} disabled={n >= max || busy} {...key(d)}>+{d}</button>)}</div> : <input className="sl" type="range" min={min} max={max} value={n} aria-label="价钱" disabled={busy} style={{ "--k": (n - min) / Math.max(1, max - min) } as never} onChange={e => { set(+e.target.value); cue("tick", 0, .8 + +e.target.value / 160); }}/>}
    <button type="button" className="go" data-testid="moa-go" disabled={busy || draft !== null} onClick={() => go(n)}>{label(n)}</button>{no}
    {root && draft !== null && createPortal(<MoneyPad draft={draft} min={min} max={max} remaining={remaining} edit={edit} apply={apply} cancel={close}/>, root)}</>;
}
export interface Pick { id: number | null; set: (id: number | null) => void }
export function Act({ snap, me, pick, go, busy }: { snap: MoaSnapshot; me: number; pick: Pick; go: (a: MoaAction) => Promise<boolean>; busy: boolean }) {
  const v = snap.view!, w = snap.wait, l = v.lot, name = (i: number) => i === me ? "你" : short(snap.players[i].name), mine = v.waiting.includes(me), cash = v.cash[me] ?? 0, left = useLeft(w?.left ?? 0, v.seq + v.step), total = w?.total || 1, timed = !!w && !w.auto;
  const send = (a: MoaAction) => { void go("lot" in a || a.type === "READY" ? a : { ...a, lot: v.lots } as MoaAction); }, open = v.step === "bid" && l?.type === "open", ring = open && l!.by !== null, k = left / total;
  // 公开拍卖快落槌时喊价，轮到我又快没时间时滴答响
  const call = ring || v.auto === "hammer" ? k < .22 ? 3 : k < .5 ? 2 : k < .78 ? 1 : 0 : 0; useEffect(() => { if (call) cue("tock", 0, 1 - call * .06); }, [call]);
  const last = mine && timed && !ring && left < 5200 ? Math.ceil(left / 1000) : 0; useEffect(() => { if (last) cue("tick"); }, [last]);
  const say = (a: ReactNode, b?: ReactNode) => <div className="say" role="status"><p>{a}</p>{b && <small>{b}</small>}</div>;
  const price = (n: number | string, t: ReactNode) => <div className="pr" key={"p" + n}><Num>{n}</Num><span>{t}</span></div>;
  const no = (t: string, a: MoaAction, off = false) => <button type="button" className="no" data-testid="moa-no" disabled={busy || off} onClick={() => { cue("out"); send(a); }}>{t}</button>;
  let body: ReactNode = null, kind = "";
  if (v.step === "play") {
    if (!mine) body = say(`${name(v.ask!)}在挑画来卖`, "挂上墙以后才知道是哪一幅");
    else if (pick.id === null) body = say("轮到你卖画", sellable(v.hand, v.held.length).length < v.hand.length ? "两个人玩时，手里有能配的才能卖双拍" : "从下面挑一幅，先看看再决定");
    else { const id = pick.id, t = typeOf(id), full = v.counts[artistOf(id)] >= 4; kind = "two"; body = <><div className="say"><p>{full ? "这是第五幅，挂上去这一季就收场" : TYPE_NAME[t]}</p><small>{full ? "这一幅不卖，只算张数" : HOW[t]}</small></div><button type="button" className="go" data-testid="moa-play" disabled={busy} onClick={() => { send({ type: "PLAY", card: id }); }}>{full ? "挂上去收场" : "卖这幅"}</button><button type="button" className="no" onClick={() => { cue("tap"); pick.set(null); }}>再挑挑</button></>; }
  } else if (v.step === "show") body = l!.ghost ? say("翻了一张没人的牌", `${painter(artistOf(l!.cards[0]))}多一幅，不拍卖`) : say(`${name(l!.sellers.at(-1)!)}${l!.cards.length > 1 ? "配上了第二幅" : "拿出了一幅"}`, nameOf(l!.cards.at(-1)!));
  else if (v.step === "pair") {
    const can = matches(v.hand, l!.cards[0]);
    if (me >= 0 && l!.mine !== null && !mine && can.length) body = say(l!.mine >= 0 ? "你的画交上去了" : "你不配", "看看有没有人排在你前面");
    else if (!mine) body = say("双拍，在找第二幅", me < 0 ? "同一位画家、不是双拍的画才能配" : snap.players.length === 2 && l!.sellers[0] !== me ? "两个人玩时只能自己配自己的" : "你手里没有能配的画，等别人");
    else if (pick.id !== null && can.includes(pick.id)) { const c = pick.id, t = typeOf(c); kind = "two"; body = <><div className="say"><p>配上就按{TYPE_NAME[t]}来卖</p><small>{l!.sellers[0] === me ? "两幅都是你的，钱全归你" : snap.settings.split === "even" ? "钱和先拿画的人平分" : "钱全归你，先拿画的人没有"}</small></div><button type="button" className="go" data-testid="moa-play" disabled={busy} onClick={() => send({ type: "PAIR", card: c })}>配上这幅</button>{no("不配", { type: "SKIP" })}</>; }
    else { kind = "one"; body = <>{say("要不要配第二幅？", `你有 ${can.length} 幅能配的，从下面点一幅`)}{no("不配", { type: "SKIP" })}</>; }
  } else if (v.step === "sold" && l!.bids) body = say("一起揭开", "出价最高的人买走");
  else if (v.step === "price") body = mine ? cash ? (kind = "money", <Money key={"price" + v.lots} min={1} max={cash} start={Math.min(cash, Math.max(1, v.value[artistOf(l!.cards[0])] || 10) * l!.cards.length)} busy={busy} remaining={timed ? left : undefined} go={n => { send({ type: "PRICE", n }); }} label={n => `标价 ${n} 万`}/>) : (kind = "one", <>{say("你没有钱了，只能标 0 万", "谁要谁拿走，没人要就归你")}<button type="button" className="go" disabled={busy} onClick={() => send({ type: "PRICE", n: 0 })}>标 0 万</button></>) : say(`${name(v.ask!)}在定价`, "没人要的话，卖家得自己买下");
  else if (v.step === "ghost") body = mine ? (kind = "two", <><div className="say"><p>要不要翻一张没人的牌？</p><small>还剩 {v.ghosts[0]} 张，翻出来只算张数，不拍卖</small></div><button type="button" className="go" disabled={busy} onClick={() => send({ type: "FLIP" })}>翻一张</button>{no("不翻", { type: "SKIP" })}</>) : say(`${name(v.ask!)}在想要不要翻牌`, `没人的牌还剩 ${v.ghosts[0]} 张`);
  else if (v.step === "bid") {
    const two = l!.cards.length > 1 ? "两幅一起，" : "";
    if (l!.type === "sealed") { const at = l!.bids?.[me]; body = me < 0 || !mine ? <>{price(at ?? "?", at == null ? "还没揭开" : "你写的价")}<div className="say" role="status"><p>{`${l!.done.length} / ${snap.players.length} 封交齐了，等大家写完`}</p><ul className="moa-box">{snap.players.map((_, i) => <li key={i}><Mail on={l!.done.includes(i)}/><small>{name(i)}</small></li>)}</ul></div></> : (kind = "money", <Money key={"seal" + v.lots} min={0} max={cash} start={0} busy={busy} remaining={timed ? left : undefined} go={n => { send({ type: "BID", n }); }} label={n => n ? `封好 ${n} 万` : "写 0 不要"}/>); }
    else if (l!.type === "fixed") { const s = l!.sellers.at(-1)!; body = <>{price(l!.bid, `${two}${name(s)}定的价`)}{mine && cash >= l!.bid ? (kind = "buy", <><button type="button" className="go" data-testid="moa-go" disabled={busy} onClick={() => send({ type: "BID", n: l!.bid })}>{l!.bid} 万买下</button>{no("不要", { type: "PASS" })}</>) : say(l!.ask === me ? "你的钱不够" : s === me ? "看谁要" : `在问${name(l!.ask!)}`, s === me ? "都不要的话，你得自己买下" : l!.said[me] === null && !l!.out.includes(me) && me >= 0 ? "还没问到你" : undefined)}</>; }
    else {
      const turn = l!.type === "once", can = me >= 0 && cash > l!.bid && l!.by !== me && v.auto !== "hammer" && (!turn || mine), quit = l!.out.includes(me), called = call === 3 ? "第三次！" : call === 2 ? "第二次" : call === 1 ? "第一次" : "";
      const head = l!.by === null ? price("0", turn ? "还没人出价" : timed && left < 6000 ? "没人要就归卖家" : "还没人出价") : price(l!.bid, called && open ? <em className="call" key={call}>{called}</em> : `${name(l!.by)}领先`);
      if (can) { kind = "money"; body = <>{head}<Money key={"bid" + v.lots} min={l!.bid + 1} max={cash} start={l!.bid + 1} busy={busy} remaining={timed ? left : undefined} go={n => { send({ type: "BID", n }); }} label={n => <>出价<small>{n} 万</small></>} fast no={no(quit ? "不跟了" : "不跟", { type: "PASS" }, quit)}/></>; }
      else if (v.auto === "hammer" && called) body = <>{price(l!.by === null ? "0" : l!.bid, l!.by === null ? "没人出价" : `${name(l!.by)}领先`)}<div className="say" role="status"><p className="cry" key={call}>{called}</p><small>{l!.by === null ? "没人要就归卖家" : `${name(l!.by)}要买走了`}</small></div></>;
      else body = <>{head}{say(v.auto === "hammer" ? l!.by === null ? "没人要，归卖家" : `${name(l!.by)}要买走了` : l!.by === me ? turn ? "你领先，看后面的人" : "你领先，看有没有人加价" : turn && l!.ask !== me ? `轮到${name(l!.ask!)}` : me < 0 ? "在竞价" : "你的钱不够再加", turn && l!.ask !== me && l!.by !== me && !quit && me >= 0 && l!.said[me] === null ? "每人只有一次机会，还没轮到你" : undefined)}</>;
    }
  }
  const away = w?.offline != null ? short(snap.players[w.offline].name) : "";
  return <div className="moa-act" data-kind={kind || undefined} data-mine={mine || undefined} data-testid="moa-act">{body}{away && <p className="away">{away}掉线了，等 45 秒由电脑代打</p>}
    {timed && <i className="tm" key={v.step + v.lots + (l?.bid ?? 0) + (l?.ask ?? "")} data-hot={left < 5200 || undefined} style={{ transform: `scaleX(${k})` }}/>}</div>;
}
