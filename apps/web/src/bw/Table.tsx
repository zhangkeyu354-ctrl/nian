import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { EDITION, ORDER, ROLES, type Role } from "../../../../packages/millions/src/data.ts";
import { WORDS, targetOf, type Cash, type Move, type News, type Purse, type View } from "../../../../packages/millions/src/engine.ts";
import { SHOW, paceOf } from "../../../../packages/millions/src/pace.ts";
import type { BwSnapshot } from "../../../../packages/millions/src/protocol.ts";
import { A, Card, Chip, gang, scene, skill } from "./Face.tsx";
import { Rain, Show } from "./Show.tsx";
import { calm, Named } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";
import { namer, tell } from "./words.ts";

/** 目标怎么出场：开进来、聚光灯下降下来、重重落地、灯牌亮起；没写的银行是探照灯扫过 */
const WAY: Record<string, string> = { car: "car", violin: "gem", egg: "gem", crown: "gem", watch: "gem", bullion: "vault", knox: "vault", mint: "vault", royal: "casino", vegas: "casino", venice: "casino", stardust: "casino" };
/** 数字慢慢走到新的值 */
export function Money({ n, wait = 0 }: { n: number; wait?: number }) {
  const [shown, set] = useState(n), from = useRef(n);
  useEffect(() => { const a = from.current; if (a === n) return; if (calm()) { from.current = n; set(n); return; } let id = 0, t0 = 0; const t = setTimeout(() => { const step = (now: number) => { t0 ||= now; const k = Math.min(1, (now - t0) / 520); from.current = Math.round(a + (n - a) * k); set(from.current); if (k < 1) id = requestAnimationFrame(step); }; id = requestAnimationFrame(step); }, wait); const end = setTimeout(() => { from.current = n; set(n); }, wait + 900); return () => { clearTimeout(t); clearTimeout(end); cancelAnimationFrame(id); }; }, [n]);
  return <>{shown}M</>;
}
/** 钱变了，在人旁边跳一个加减数 */
function Delta({ n, wait }: { n: number; wait: number }) {
  const was = useRef(n), [pop, set] = useState<{ id: number; d: number } | null>(null);
  useEffect(() => { const d = n - was.current; was.current = n; if (!d) return; const t = setTimeout(() => set(x => ({ id: (x?.id ?? 0) + 1, d })), wait), end = setTimeout(() => set(null), wait + 1900); return () => { clearTimeout(t); clearTimeout(end); }; }, [n]);
  return pop && <em className="bw-delta" key={pop.id} data-down={pop.d < 0 || undefined}>{pop.d > 0 ? "+" : "−"}{Math.abs(pop.d)}M</em>;
}
/** 一小摞钱，数目越大越高 */
const Pile = ({ n }: { n: number }) => <i className="bw-pile" aria-hidden="true">{Array.from({ length: Math.max(1, Math.min(6, n)) }, (_, i) => <img key={i} src={A + "wad.webp"} alt="" style={{ "--i": i } as CSSProperties}/>)}</i>;
/** 一沓沓钱从一个地方飞到另一个地方 */
function fly(box: HTMLElement | null, list: Cash[], lead = 250) {
  if (!box || !list.length || calm() || document.hidden) return; const air = box.querySelector(".bw-air"), home = box.getBoundingClientRect(); if (!air) return;
  const spot = (p: Purse) => { const e = box.querySelector(typeof p === "number" ? `[data-who="${p}"] :is(.bw-bust, .bw-own)` : p === "pool" ? ".bw-pool" : ".bw-bank") ?? box, r = e.getBoundingClientRect(); return [r.left + r.width / 2 - home.left, r.top + r.height / 2 - home.top]; };
  let k = 0; for (const c of list.slice(0, 24)) { const a = spot(c.from), b = spot(c.to), n = Math.min(3, Math.ceil(c.n / 3)), at = lead + Math.min(k++, 9) * 110; for (let i = 0; i < n; i++) setTimeout(() => { if (!box.isConnected) return; const e = document.createElement("img"); e.src = A + "wad.webp"; e.className = "bw-wad"; air.append(e); cue("cash", 380); const tilt = (i - 1) * 14; try { e.animate([{ transform: `translate(${a[0]}px,${a[1]}px) rotate(${tilt}deg) scale(.5)`, opacity: 0 }, { transform: `translate(${a[0]}px,${a[1] - 12}px) rotate(${tilt}deg)`, opacity: 1, offset: .14 }, { transform: `translate(${(a[0] + b[0]) / 2}px,${Math.min(a[1], b[1]) * .5 + (a[1] + b[1]) * .25 - 30}px) rotate(${-tilt}deg)`, offset: .55 }, { transform: `translate(${b[0]}px,${b[1]}px) rotate(0deg) scale(.7)`, opacity: 1, offset: .94 }, { transform: `translate(${b[0]}px,${b[1]}px) scale(.5)`, opacity: 0 }], { duration: 640, easing: "ease-in-out" }).onfinish = () => e.remove(); } catch { e.remove(); } setTimeout(() => e.remove(), 900); }, at + i * 80); }
}
function Clock({ left, step, all }: { left: number | null; step: number; all: number }) {
  const [end, set] = useState(() => performance.now() + (left ?? 0)), [now, tick] = useState(performance.now()); useEffect(() => { set(performance.now() + (left ?? 0)); tick(performance.now()); }, [step, left]);
  useEffect(() => { if (left === null) return; const t = setInterval(() => tick(performance.now()), 250); return () => clearInterval(t); }, [left === null]); if (left === null) return null; const rest = Math.max(0, end - now), s = Math.ceil(rest / 1000);
  return <span className="bw-clock" data-late={rest < 10_000 || undefined} aria-label={`还剩 ${s} 秒`}><i style={{ transform: `scaleX(${Math.min(1, rest / all)})` }}/><b>{s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : s}</b></span>;
}
type Mode = { k: "bid" | "ask" | "say" | "quit"; slot: number } | { k: "word" } | null;
const FATE = { in: "", quit: "退出", clash: "撞了", named: "被点名" } as const, sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

export function Table({ snap, me, go, busy }: { snap: BwSnapshot; me: number; go: (m: Move) => Promise<boolean>; busy: boolean }) {
  const v = snap.view!, e = v.rules.edition, t = targetOf(e, v.target), root = useRef<HTMLElement>(null), who = namer(snap, me), my = v.waiting.includes(me);
  const [mode, setMode] = useState<Mode>(null), [amount, setAmount] = useState(1), [picked, setPicked] = useState<Role[]>([]), [bubbles, setBubbles] = useState<Record<number, { id: number; text: string }>>({}), [toast, setToast] = useState<{ id: number; text: string } | null>(null), [list, setList] = useState(false), [deaf, setDeaf] = useState<Record<number, string>>({}), [exit, setExit] = useState<{ id: number; who: number; n: number } | null>(null);
  const mine = v.slots.flatMap((x, i) => x.who === me ? [i] : []), here = mine.filter(i => v.slots[i].fate === "in"), talking = v.phase === "talk", mute = e === "old" && !here.length, others = Array.from({ length: v.n - (me < 0 ? 0 : 1) }, (_, i) => (Math.max(0, me) + (me < 0 ? 0 : 1) + i) % v.n);
  const act = async (m: Move) => { cue("tap"); return go(m); };
  useEffect(() => { setMode(null); setPicked([]); setList(false); }, [v.step]);
  // 谈判一结束，话和提示都收掉，别压着亮身份
  useEffect(() => { if (v.phase !== "talk" && v.phase !== "vote") { setToast(null); setBubbles({}); setExit(null); } }, [v.phase]);
  // 正在谈的那份没了，就把出价的小窗收起来
  useEffect(() => { if (mode && "slot" in mode && v.slots[mode.slot]?.fate !== "in") setMode(null); }, [v]);
  const first = useRef(true), seen = useRef(v.seq);
  useEffect(() => {
    const fresh: News[] = v.news.filter(x => x.id > seen.current); seen.current = v.seq; if (!fresh.length) return;
    for (const x of fresh) {
      if (x.k === "word") { cue("word"); setBubbles(b => ({ ...b, [x.who]: { id: x.id, text: WORDS[x.word!] } })); setTimeout(() => setBubbles(b => b[x.who]?.id === x.id ? Object.fromEntries(Object.entries(b).filter(([k]) => Number(k) !== x.who)) : b), 3200); continue; }
      if (x.k === "deal" || x.k === "quit") { setExit({ id: x.id, who: x.who, n: x.n ?? 0 }); setTimeout(() => setExit(y => y?.id === x.id ? null : y), 2300); }
      const text = x.k === "deal" ? `${who(x.who)}收了 ${x.n}M，退出` : x.k === "quit" ? `${who(x.who)}退出了` : x.k === "peek" ? `${who(x.who)}偷看了${who(v.slots[x.slot!].who)}的身份` : x.ok ? "表决通过" : "表决没通过，接着谈";
      setToast({ id: x.id, text }); setTimeout(() => setToast(y => y?.id === x.id ? null : y), 2800); cue(x.k === "deal" ? "deal" : "quit"); if (x.cash) fly(root.current, x.cash, 0);
    }
  }, [v.seq]);
  useEffect(() => {
    if (first.current) { first.current = false; if (v.phase !== "target") return; } const c = v.call;
    switch (v.phase) {
      case "target": cue("title"); break; case "line": v.line.forEach((_, i) => cue("card", 200 + i * 110)); break; case "close": cue("hush"); break;
      case "choose": case "say": case "name": case "steal": case "vote": if (my) { cue("turn"); buzz(30); } break; case "talk": cue("turn"); break;
      case "call": if (c?.kind === "none") cue("none"); if (c) fly(root.current, c.cash, SHOW[c.kind] + 50); break;
      case "split": cue("split"); fly(root.current, v.split!.cash, 900); break;
    }
  }, [v.step]);
  const names = snap.players.map((_, p) => who(p));
  const pops = v.phase === "call" && v.call ? SHOW[v.call.kind] + 650 : v.phase === "split" ? 1500 : 350;
  // 有人出价，钱从他那里推到对方面前（还没付，只是摆出来）
  const bids = useRef(v.slots.map(x => [...x.bids]));
  useEffect(() => { const old = bids.current; bids.current = v.slots.map(x => [...x.bids]); if (v.phase !== "talk" || old.length !== v.slots.length) return; v.slots.forEach((x, i) => x.bids.forEach((n, p) => { if (n > (old[i][p] ?? 0)) fly(root.current, [{ from: p, to: x.who, n: 1 }], 0); })); }, [v]);
  const [line, sub] = tell(v, who, me), c = v.call, resolving = ["close", "name", "steal", "call", "split", "tally"].includes(v.phase), order = ORDER[e], at = c ? order.indexOf(c.role) : -1, all = v.phase === "talk" ? v.rules.talk * 1000 : paceOf(v) || 1;
  const open = (slot: number) => { cue("tap"); const x = v.slots[slot]; setMode({ k: "bid", slot }); setAmount(x.bids[me] || Math.max(1, Math.min(v.cash[me], x.ask !== null ? Math.max(1, x.ask - sum(x.bids)) : 2))); };
  const room = (slot: number) => v.cash[me] - sum(v.slots.map(x => x.bids[me] ?? 0)) + (v.slots[slot].bids[me] ?? 0);
  const seat = (p: number) => {
    const slots = v.slots.flatMap((x, i) => x.who === p ? [i] : []), player = snap.players[p], live = slots.filter(i => v.slots[i].fate === "in"), can = talking && here.length + Number(!mute) > 0 && me >= 0 && !mute && live.length > 0, mark = v.phase === "steal" && my ? slots.filter(i => v.marks.includes(i)) : [], Tag = can || mark.length ? "button" : "div", acting = c && ["call", "name", "steal"].includes(v.phase) && slots.some(i => c.slots.includes(i)), gone = slots.length > 0 && !live.length;
    return <Tag key={p} {...(Tag === "button" ? { type: "button" as const, onClick: () => mark.length ? void act({ type: "STEAL", slot: mark[0] }) : open(live[0]) } : {})} className="bw-seat" data-who={p} data-testid={"bw-seat-" + p} data-can={can || undefined} data-mark={mark.length || undefined} data-gone={gone || undefined} data-act={acting || undefined} data-turn={v.phase === "say" && v.waiting[0] === p || undefined} data-off={player && !player.online || undefined} data-two={slots.length > 1 || undefined} data-sel={mode && "slot" in mode && slots.includes(mode.slot) || undefined}>
      <span className="bw-bust"><img src={gang(p, slots.some(i => !["in", "quit"].includes(v.slots[i].fate)))} alt=""/></span>
      <span className="bw-hand">{slots.map(i => <span key={i} data-fate={v.slots[i].fate} data-hit={c?.slots.includes(i) || undefined}><Card role={v.slots[i].role} plain/>{v.slots[i].fate !== "in" && <em>{FATE[v.slots[i].fate]}</em>}</span>)}{v.phase === "choose" && v.chosen[p] && <span><Card role={null}/></span>}</span>
      {v.leader === p && <em className="bw-lead">领队</em>}
      {(v.phase === "say" || talking || v.phase === "vote") && !gone && <span className="bw-tags">{live.map(i => v.slots[i].said && <Chip key={i} role={v.slots[i].said!}/>)}</span>}{talking && !gone && <span className="bw-prices">{live.map(i => { const x = v.slots[i], got = sum(x.bids); return <span key={"b" + i} className="bw-price" data-offer={got || undefined}>{got > 0 && <img src={A + "wad.webp"} alt=""/>}{x.ask !== null ? `要 ${x.ask}M` : ""}{got ? `${x.ask !== null ? "，" : ""}已出 ${got}M` : ""}</span>; })}</span>}
      {talking && v.ready[p] && !gone && <em className="bw-done">谈完</em>}{player?.auto && <em className="bw-auto">电脑代打</em>}
      <span className="bw-name"><span>{who(p)}</span><b><Money n={v.cash[p]} wait={pops}/></b></span>
      <Delta n={v.cash[p]} wait={pops}/>{bubbles[p] && <span className="bw-bubble" key={bubbles[p].id}>{bubbles[p].text}</span>}
    </Tag>;
  };
  const label = (i: number) => mine.length > 1 && v.slots[i].role ? ROLES[v.slots[i].role!].name : "", my2 = (i: number) => label(i) ? `${label(i)}：` : "";
  const panel = () => {
    if (me < 0) return <p className="bw-note">你在旁观</p>;
    if (v.phase === "choose") return v.mine ? <p className="bw-note">你派出{v.mine.map(r => ROLES[r].name).join("和")}</p> : null;
    if (v.phase === "say" && my) { const i = mine.find(x => !v.slots[x].said)!; return <><p className="bw-ask">{label(i) ? `${label(i)}这一份，你说是` : "你说自己是"}</p><div className="bw-says">{v.roles.map(r => <button type="button" key={r} data-testid={"bw-say-" + r} disabled={busy} onClick={() => void act({ type: "SAY", slot: i, role: r })}><Chip role={r}/></button>)}<button type="button" data-testid="bw-say-none" disabled={busy} onClick={() => void act({ type: "SAID" })}><span className="bw-chip blank">不说</span></button></div></>; }
    if (v.phase === "vote") return my ? <><p className="bw-ask">现在就结束谈判吗？</p><div className="bw-row"><button type="button" className="bw-btn main" data-testid="bw-yes" disabled={busy} onClick={() => void act({ type: "BALLOT", yes: true })}>同意，亮牌</button><button type="button" className="bw-btn" data-testid="bw-no" disabled={busy} onClick={() => void act({ type: "BALLOT", yes: false })}>再谈谈</button></div></> : <p className="bw-note">{v.votes?.[me] === null ? "退出的人不投票" : "等其他人投票"}</p>;
    if (v.phase === "name" && my) return <><p className="bw-ask">点掉哪一种？是这个身份的人全部出局</p><div className="bw-says">{v.nameable.map(r => <button type="button" key={r} data-testid={"bw-name-" + r} disabled={busy} onClick={() => void act({ type: "NAME", role: r })}><Chip role={r}/></button>)}</div></>;
    if (v.phase === "steal" && my) return <><p className="bw-ask">偷谁 2M？</p><div className="bw-row">{v.marks.map(i => <button type="button" key={i} className="bw-btn main" data-testid={"bw-steal-" + i} disabled={busy} onClick={() => void act({ type: "STEAL", slot: i })}><Named text={who(v.slots[i].who)} names={names}/></button>)}</div></>;
    if (talking && mode?.k === "bid") { const x = v.slots[mode.slot], name = who(x.who), twin = v.slots.flatMap((y, i) => y.who === x.who && y.fate === "in" ? [i] : []), most = room(mode.slot); return <>
      <div className="bw-target"><img src={gang(x.who)} alt=""/><p className="bw-ask">{x.ask !== null ? `${name}要 ${x.ask}M 才退${sum(x.bids) ? `，已出 ${sum(x.bids)}M` : ""}` : `${name}退出，你给多少？`}</p><Pile n={Math.min(amount, Math.max(1, most))}/></div>{twin.length > 1 && <div className="bw-says">{twin.map((i, k) => <button type="button" key={i} aria-pressed={i === mode.slot} onClick={() => open(i)}><span className="bw-chip blank">{k ? "右边那张" : "左边那张"}</span></button>)}</div>}
      <div className="bw-step"><button type="button" aria-label="少 1M" disabled={amount <= 1} onClick={() => { cue("tap"); setAmount(a => a - 1); }}>−</button><b data-testid="bw-amount">{Math.min(amount, Math.max(1, most))}M</b><button type="button" aria-label="多 1M" disabled={amount >= most} onClick={() => { cue("tap"); setAmount(a => a + 1); }}>+</button><button type="button" className="bw-btn main" data-testid="bw-bid" disabled={busy || most < 1} onClick={() => void act({ type: "BID", slot: mode.slot, n: Math.min(amount, most) }).then(ok => ok && setMode(null))}>{most < 1 ? "你没钱了" : "出这个价"}</button></div>
      <div className="bw-row">{x.bids[me] > 0 && <button type="button" className="bw-btn" data-testid="bw-unbid" disabled={busy} onClick={() => void act({ type: "BID", slot: mode.slot, n: 0 }).then(ok => ok && setMode(null))}>不出了</button>}{v.threats[me] > 0 && !v.peeked.includes(mode.slot) && <button type="button" className="bw-btn" data-testid="bw-peek" disabled={busy} onClick={() => void act({ type: "PEEK", slot: mode.slot }).then(ok => ok && setMode(null))}>用威吓卡看他的身份</button>}<button type="button" className="bw-btn" onClick={() => setMode(null)}>返回</button></div></>; }
    if (talking && mode?.k === "ask") { const x = v.slots[mode.slot]; return <><p className="bw-ask">{my2(mode.slot)}别人凑够这个数，你就退出</p><div className="bw-step"><button type="button" aria-label="少 1M" disabled={amount <= 1} onClick={() => setAmount(a => a - 1)}>−</button><b>{amount}M</b><button type="button" aria-label="多 1M" disabled={amount >= 40} onClick={() => setAmount(a => a + 1)}>+</button><button type="button" className="bw-btn main" data-testid="bw-ask" disabled={busy} onClick={() => void act({ type: "ASK", slot: mode.slot, n: amount }).then(ok => ok && setMode(null))}>开这个价</button></div><div className="bw-row">{x.ask !== null && <button type="button" className="bw-btn" disabled={busy} onClick={() => void act({ type: "ASK", slot: mode.slot, n: null }).then(ok => ok && setMode(null))}>收回开价</button>}<button type="button" className="bw-btn" onClick={() => setMode(null)}>返回</button></div></>; }
    if (talking && mode?.k === "say") return <><p className="bw-ask">{my2(mode.slot)}改口说自己是</p><div className="bw-says">{v.roles.map(r => <button type="button" key={r} data-testid={"bw-say-" + r} aria-pressed={v.slots[mode.slot].said === r} disabled={busy} onClick={() => void act({ type: "SAY", slot: mode.slot, role: r }).then(ok => ok && setMode(null))}><Chip role={r}/></button>)}<button type="button" onClick={() => setMode(null)}><span className="bw-chip blank">返回</span></button></div></>;
    if (talking && mode?.k === "quit") { const x = v.slots[mode.slot]; return <><p className="bw-ask">{my2(mode.slot)}现在退出，拿回 {x.ante}M，这轮不分赃，也不能反悔</p><div className="bw-row"><button type="button" className="bw-btn red" data-testid="bw-quit-ok" disabled={busy} onClick={() => void act({ type: "QUIT", slot: mode.slot })}>退出</button><button type="button" className="bw-btn" onClick={() => setMode(null)}>再想想</button></div></>; }
    if (talking && mode?.k === "word") return <><div className="bw-says words">{WORDS.map((w, i) => <button type="button" key={w} data-testid={"bw-word-" + i} disabled={busy} onClick={() => void act({ type: "WORD", word: i }).then(() => setMode(null))}><span className="bw-chip blank">{w}</span></button>)}<button type="button" onClick={() => setMode(null)}><span className="bw-chip blank">返回</span></button></div></>;
    if (talking) {
      const offers = here.filter(i => sum(v.slots[i].bids) > 0), set = (k: "ask" | "say" | "quit") => (i: number) => { cue("tap"); if (k === "ask") setAmount(v.slots[i].ask ?? 4); setMode({ k, slot: i }); }, call = v.leader === me && e === "new" && v.called < 3;
      const small = (i: number) => <><button type="button" className="bw-btn" data-testid={"bw-open-ask-" + i} onClick={() => set("ask")(i)}>{v.slots[i].ask !== null ? `要 ${v.slots[i].ask}M` : "开价"}</button><button type="button" className="bw-btn" data-testid={"bw-open-say-" + i} onClick={() => set("say")(i)}>改口</button></>, leave = (i: number) => <button type="button" className="bw-btn red" data-testid={"bw-quit-" + i} onClick={() => set("quit")(i)}>退出</button>;
      const talk = <button type="button" className="bw-btn" data-testid="bw-words" onClick={() => { cue("tap"); setMode({ k: "word" }); }}>说话</button>, one = here.length === 1;
      const rivals = v.slots.flatMap((x, i) => x.who !== me && x.fate === "in" && x.said && here.some(j => v.slots[j].role === x.said) ? [i] : []), foe = rivals[0];
      if (!here.length) return <><p className="bw-note">{mute ? "你退出了，这轮不能再说话" : "你退出了，可以接着说话，别亮身份"}</p>{!mute && <div className="bw-row"><button type="button" className="bw-btn" onClick={() => setMode({ k: "word" })}>说句话</button>{call && <button type="button" className="bw-btn" data-testid="bw-vote" disabled={busy} onClick={() => void act({ type: "VOTE" })}>提议结束</button>}</div>}</>;
      return <>{offers.map(i => { const x = v.slots[i], n = sum(x.bids), from = x.bids.flatMap((y, p) => y > 0 ? [p] : []), key = x.bids.join(), title = <><span className="faces" data-many={from.length > 1 || undefined}>{from.slice(0, 4).map(p => <span key={p}><img src={gang(p)} alt={who(p)}/>{from.length > 1 && <i>{x.bids[p]}M</i>}</span>)}</span><span className="what"><b>{from.length > 1 ? `${from.length} 个人凑` : who(from[0])}</b><em>{label(i) ? `出 ${n}M，请你的${label(i)}退出` : `出 ${n}M，请你退出`}</em></span><Pile n={n}/></>;
          return deaf[i] === key ? <button type="button" key={i} className="bw-offer shut" data-testid={"bw-hear-" + i} onClick={() => { cue("tap"); setDeaf(d => ({ ...d, [i]: "" })); }}>{title}</button>
            : <div key={i + key} className="bw-offer"><div>{title}</div><div className="bw-row"><button type="button" className="bw-btn take" data-testid={"bw-take-" + i} disabled={busy} onClick={() => void act({ type: "TAKE", slot: i, n })}>收下 {n}M</button><button type="button" className="bw-btn" data-testid={"bw-deaf-" + i} onClick={() => { cue("tap"); setDeaf(d => ({ ...d, [i]: key })); }}>不理</button></div></div>; })}
        {!offers.length && foe !== undefined && <button type="button" className="bw-offer foe" data-testid="bw-foe" onClick={() => open(foe)}><span className="faces" data-many={new Set(rivals.map(i => v.slots[i].who)).size > 1 || undefined}>{[...new Set(rivals.map(i => v.slots[i].who))].slice(0, 4).map(p => <span key={p}><img src={gang(p)} alt={who(p)}/></span>)}</span><span className="what"><b>{new Set(rivals.map(i => v.slots[i].who)).size > 1 ? `${new Set(rivals.map(i => v.slots[i].who)).size} 个人` : who(v.slots[foe].who)}</b><em>也说是{ROLES[v.slots[foe].said!].name}</em></span><span className="go">出钱请走</span></button>}
        {here.map(i => <div className="bw-acts" key={i}>{label(i) && <Chip role={v.slots[i].role!}/>}{small(i)}{one && talk}{leave(i)}</div>)}
        <div className="bw-row">{!one && talk}{call && <button type="button" className="bw-btn" data-testid="bw-vote" disabled={busy} onClick={() => void act({ type: "VOTE" })}>提议结束</button>}<button type="button" className="bw-btn main" data-testid="bw-ready" aria-pressed={v.ready[me]} disabled={busy} onClick={() => void act({ type: "READY", on: !v.ready[me] })}>{v.ready[me] ? "接着谈" : "我谈完了"}</button></div></>;
    }
    const last = mine.map(i => v.slots[i]); return <p className="bw-note">{last.length && last.every(x => x.fate !== "in") ? last.some(x => x.fate === "quit") ? "你已经退出" : last.some(x => x.fate === "clash") ? "你和别人撞了身份" : "你被点名了" : v.phase === "say" ? "听听别人怎么说" : ""}</p>;
  };
  const loot = e === "new" ? v.pool : t.face, tone = (r: Role) => t.bonus[r];
  const k = v.n === 3 ? 2 : 1, toggle = (r: Role) => { cue("card"); setPicked(p => p.includes(r) ? p.filter(x => x !== r) : [...p, r].slice(-k)); };
  return <section className="bw-table" ref={root} data-phase={v.phase} data-step={v.step} data-n={v.n} data-testid="bw-table">
    <div className="bw-crew" data-count={others.length}>{others.map(seat)}</div>
    <div className="bw-stage">
      <i className="bw-rays" aria-hidden="true"/>{v.phase === "split" && v.split!.kind === "share" && <Rain n={16}/>}<img className="bw-scene" key={v.target} src={scene(v.target)} alt=""/>
      <div className="bw-plate"><b>{t.name}</b><span>{Object.entries(t.bonus).map(([r, n]) => <Chip key={r} role={r as Role}>{ROLES[r as Role].name} +{n}M</Chip>)}</span></div>
      <div className="bw-pool" aria-label={`${e === "new" ? "赃款" : "战利品"} ${loot}M`}><small>{e === "new" ? "赃款" : "战利品"}</small><b><Money n={loot} wait={500}/></b></div><i className="bw-bank"/>
      <div className="bw-say" key={v.phase === "talk" || v.phase === "vote" ? "t" + v.round + v.phase : v.step} role="status">{v.phase === "call" && c && c.kind === "none" && <span className="bw-show" data-kind={c.kind}><Card role={c.role}/></span>}<span><b><Named text={line} names={names}/></b>{sub && <small>{sub}</small>}</span></div>
      {exit && <div className="bw-exit" key={exit.id} data-paid={exit.n > 0 || undefined} aria-hidden="true"><span><img src={gang(exit.who)} alt=""/>{exit.n > 0 && <img className="bag" src={A + "wad.webp"} alt=""/>}</span></div>}
      {toast && <div className="bw-toast" key={toast.id} role="status"><Named text={toast.text} names={names}/></div>}
      {v.line.length > 0 && <div className="bw-line" style={{ "--n": v.line.length + 1 } as CSSProperties} aria-label="翻开的身份">{v.line.map((r, i) => <span key={i} style={{ "--i": i } as CSSProperties} data-now={resolving && c?.role === r || undefined} data-past={resolving && c && order.indexOf(r) < at && r !== v.named || undefined} data-same={talking && mine.some(j => v.slots[j].role === r && v.slots[j].fate === "in") || undefined}><Card role={r}/></span>)}<span style={{ "--i": v.line.length } as CSSProperties}><Card role={null}/></span></div>}
    </div>
    <div className="bw-mine" data-hot={my && !(talking && v.ready[me]) || undefined}>
      {me >= 0 && <div className="bw-me" data-who={me}><div className="bw-own">{(mine.length ? mine.map(i => ({ role: v.slots[i].role, fate: v.slots[i].fate, i })) : (v.mine ?? []).map((role, i) => ({ role, fate: "in" as const, i }))).map(x => <span key={x.i} data-fate={x.fate}><Card role={x.role}/>{x.fate !== "in" && <em>{FATE[x.fate]}</em>}</span>)}{!mine.length && !v.mine && <img src={gang(me)} alt=""/>}</div><span className="bw-name"><span>{v.leader === me ? "领队" : "你"}</span><b data-testid="bw-cash"><Money n={v.cash[me]} wait={pops}/></b></span>{v.threats[me] > 0 && <small className="bw-threat">威吓卡 {v.threats[me]}</small>}<Delta n={v.cash[me]} wait={pops}/>{bubbles[me] && <span className="bw-bubble" key={bubbles[me].id}>{bubbles[me].text}</span>}</div>}
      <div className="bw-panel">{snap.left !== null && (my || talking) && v.phase !== "tally" && <Clock left={snap.left} step={v.step} all={all}/>}{panel()}</div>
    </div>
    <div className="bw-air" aria-hidden="true"/>
    {v.phase === "call" && c && c.kind !== "none" && <Show key={v.step} v={v} line={line} sub={sub} names={names} step={v.step}/>}
    {v.phase === "close" && <div className="bw-hush" aria-hidden="true"><i/></div>}
    {v.phase === "target" && <div className="bw-opening" data-way={WAY[v.target] ?? "bank"} key={v.round}><p>第 {v.round + 1} 轮<small>共 {EDITION[e].rounds} 轮</small></p><img src={scene(v.target)} alt=""/><h2>{t.name}</h2><b>{t.face}M</b><span>{who(v.leader)}当领队</span></div>}
    {v.phase === "choose" && my && <div className="bw-pick" role="dialog" aria-label="挑身份"><header><h2>{k > 1 ? "挑两个身份" : "这一趟你是谁"}</h2><span><i className="bw-what">{t.name} {t.face}M，</i>入场 {t.ante}M{k > 1 ? "一份" : ""}</span>{snap.left !== null && <Clock left={snap.left} step={v.step} all={all}/>}</header><ul data-count={v.roles.length}>{v.roles.map(r => { const off = !v.can.includes(r); return <li key={r}><button type="button" data-testid={"bw-role-" + r} disabled={off} aria-pressed={picked.includes(r)} onClick={() => toggle(r)}><Card role={r}/><small>{off ? "上一轮用过，这轮不能用" : skill(r, e)}</small>{tone(r) && <em>{e === "new" ? "赃款" : "你"} +{tone(r)}M</em>}</button></li>; })}</ul><button type="button" className="bw-btn main" data-testid="bw-choose" disabled={busy || picked.length !== k} onClick={() => void act({ type: "CHOOSE", roles: picked })}>{picked.length === k ? `派${picked.map(r => ROLES[r].name).join("和")}去` : k > 1 ? `还差 ${k - picked.length} 个` : "选一个"}</button></div>}
    {v.phase === "tally" && !list && <div className="bw-tally" role="dialog" aria-label="这一轮的结果"><header><h2>{line}</h2><p>{sub}</p></header><ol>{Array.from({ length: v.n }, (_, p) => p).sort((a, b) => v.cash[b] - v.cash[a]).map((p, row) => { const d = v.cash[p] - v.before[p]; return <li key={p} style={{ "--i": row } as CSSProperties} data-me={p === me || undefined}><img src={gang(p, d < 0)} alt=""/><span><b>{who(p)}</b><small>{v.slots.filter(x => x.who === p).map((x, i) => <span key={i}>{x.role ? <Chip role={x.role}/> : <span className="bw-chip blank">没亮</span>}{FATE[x.fate]}</span>)}</small></span><i data-up={d > 0 || undefined} data-down={d < 0 || undefined}>{d > 0 ? "+" : d < 0 ? "−" : ""}{Math.abs(d)}</i><strong>{v.cash[p]}M</strong></li>; })}</ol>
      <footer>{v.next !== null && !v.over && <p>{v.next === me ? "下一轮你当领队" : `下一轮${who(v.next)}当领队`}</p>}{me >= 0 && <button type="button" className="bw-btn main" data-testid="bw-next" disabled={busy || v.ready[me]} onClick={() => void act({ type: "NEXT" })}>{v.ready[me] ? `等其他人，${v.ready.filter(Boolean).length} / ${v.n}` : v.over ? "看谁赢了" : "下一轮"}</button>}</footer></div>}
  </section>;
}
