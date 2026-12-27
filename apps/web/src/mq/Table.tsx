import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { CARDS, type Role } from "../../../../packages/mascarade/src/data.ts";
import type { Coin, Move, Purse, View } from "../../../../packages/mascarade/src/engine.ts";
import type { MqSnapshot } from "../../../../packages/mascarade/src/protocol.ts";
import { PACE } from "../../../../packages/mascarade/src/pace.ts";
import { A, Card, guest, mask, Stack } from "./Face.tsx";
import { arrange, type Plan } from "./layout.ts";
import { calm, Sheet } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";
import { namer, tell } from "./words.ts";

/** 换面具时已经飞起来的牌、还在路上的钱 */
const back = (coins: number[], court: number, list: Coin[]) => { const c = [...coins]; let k = court; for (const x of [...list].reverse()) { if (typeof x.to === "number") c[x.to] -= x.n; else if (x.to === "court") k -= x.n; if (typeof x.from === "number") c[x.from] += x.n; else if (x.from === "court") k += x.n; } return { coins: c, court: k }; };
const hasCoins = (v: View) => v.fx && "coins" in v.fx && (v.phase === "fx" && v.fx.k === "power" || v.phase === "told" && v.fx.k === "told" || v.phase === "fine" && v.fx.k === "fine") ? v.fx.coins : null;

/** 桌上显示的钱：一枚枚飞到了才变 */
function useMoney(v: View, root: React.RefObject<HTMLElement | null>) {
  const [shown, set] = useState({ coins: v.coins, court: v.court }), first = useRef(true), at = v.step;
  useLayoutEffect(() => {
    const list = hasCoins(v), box = root.current;
    if (first.current || !list?.length || !box || calm() || document.hidden) { first.current = false; set({ coins: v.coins, court: v.court }); return; }
    let now = back(v.coins, v.court, list); set(now);
    const air = box.querySelector(".mq-air")!, home = box.getBoundingClientRect(), timers: number[] = [], made: HTMLElement[] = [], lead = v.phase === "fine" ? 150 : 480;
    const spot = (p: Purse) => { const e = box.querySelector(p === "bank" ? ".mq-bank" : p === "court" ? ".mq-court" : `[data-pos="${p}"] .mq-stack`) ?? box, r = e.getBoundingClientRect(); return { x: r.left + r.width / 2 - home.left, y: (p === "court" ? r.top + r.height * .45 : p === "bank" ? r.top : r.bottom - 12) - home.top }; };
    const both = list.length === 2 && list[0].from === list[1].to && list[0].to === list[1].from; let order = 0;
    list.forEach((c, k) => {
      const from = spot(c.from), to = spot(c.to), n = Math.min(c.n, 8), begin = both ? 0 : order, gap = v.phase === "fine" ? 0 : 70; if (!both && v.phase !== "fine") order += n * gap + 60;
      for (let i = 0; i < n; i++) {
        const delay = lead + begin + i * gap, share = i === n - 1 ? c.n - (n - 1) : 1;
        timers.push(window.setTimeout(() => {
          const e = document.createElement("i"); e.className = "mq-fly"; air.append(e); made.push(e); const lift = Math.min(110, 34 + Math.hypot(to.x - from.x, to.y - from.y) * .3) * (both && k ? -.6 : 1);
          now = typeof c.from === "number" ? { ...now, coins: now.coins.map((x, p) => p === c.from ? x - share : x) } : c.from === "court" ? { ...now, court: now.court - share } : now; set(now);
          const done = () => { e.remove(); now = typeof c.to === "number" ? { ...now, coins: now.coins.map((x, p) => p === c.to ? x + share : x) } : c.to === "court" ? { ...now, court: now.court + share } : now; set(now); cue("coin"); };
          try { e.animate([{ transform: `translate(${from.x}px,${from.y}px)` }, { transform: `translate(${(from.x + to.x) / 2}px,${(from.y + to.y) / 2 - lift}px)`, easing: "ease-in" }, { transform: `translate(${to.x}px,${to.y}px)` }], { duration: 430, easing: "ease-out" }).onfinish = done; } catch { done(); }
        }, delay));
      }
    });
    timers.push(window.setTimeout(() => set({ coins: v.coins, court: v.court }), Math.max(900, PACE[v.phase] - 60)));
    return () => { timers.forEach(clearTimeout); made.forEach(e => e.remove()); };
  }, [at]);
  return shown;
}
/** 换面具：两张牌滑到一起，盖上手帕，再滑开。真换假换一模一样，这里也不知道是哪种。 */
function useSwap(v: View, root: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const f = v.fx, box = root.current; if (v.phase !== "swap" || f?.k !== "swap" || !box || calm()) return;
    const home = box.getBoundingClientRect(), air = box.querySelector(".mq-air")!, cards = [f.a, f.b].map(p => box.querySelector<HTMLElement>(`[data-pos="${p}"] .mq-card`)); if (!cards[0] || !cards[1]) return;
    const r = cards.map(c => c!.getBoundingClientRect()), mid = { x: (r[0].left + r[0].width / 2 + r[1].left + r[1].width / 2) / 2 - home.left, y: (r[0].top + r[0].height / 2 + r[1].top + r[1].height / 2) / 2 - home.top }, center = box.querySelector(".mq-center")!.getBoundingClientRect();
    // 手帕总在桌子中间那一带，不盖住人脸
    mid.x = mid.x * .35 + (center.left + center.width / 2 - home.left) * .65; mid.y = mid.y * .3 + (center.top + center.height * .55 - home.top) * .7;
    const T = PACE.swap - 80, made: HTMLElement[] = [], size = Math.max(110, Math.min(170, home.width * .3));
    try {
      r.forEach((q, i) => {
        const e = document.createElement("span"); e.className = "mq-slip"; e.style.width = q.width + "px"; e.style.height = q.height + "px"; e.innerHTML = `<img src="${A}back.webp" alt="">`; air.append(e); made.push(e); cards[i]!.style.visibility = "hidden";
        const from = `translate(${q.left - home.left}px,${q.top - home.top}px)`, to = `translate(${mid.x - q.width / 2 + (i ? 16 : -16)}px,${mid.y - q.height / 2}px) rotate(${i ? 9 : -9}deg)`;
        e.animate([{ transform: from, easing: "cubic-bezier(.3,.7,.4,1)" }, { transform: to, offset: .27 }, { transform: to, offset: .72, easing: "cubic-bezier(.5,0,.3,1)" }, { transform: from }], { duration: T, fill: "both" });
      });
      const k = document.createElement("img"); k.className = "mq-kerchief"; k.src = A + "kerchief.webp"; k.style.width = size + "px"; air.append(k); made.push(k); const o = `translate(${mid.x - size / 2}px,${mid.y - size / 2}px)`;
      k.animate([{ transform: o + " translateY(-90px) rotate(-14deg) scale(.7)", opacity: 0 }, { transform: o + " translateY(-60px) rotate(-10deg) scale(.9)", opacity: 1, offset: .16 }, { transform: o + " rotate(3deg) scale(1.04)", offset: .3 }, { transform: o + " rotate(-5deg) scale(1,.94)", offset: .4 }, { transform: o + " rotate(6deg) scale(1.03,1)", offset: .5 }, { transform: o + " rotate(-4deg) scale(1,.95)", offset: .6 }, { transform: o + " rotate(0deg)", offset: .7 }, { transform: o + " translateY(-70px) rotate(12deg) scale(.85)", opacity: 1, offset: .82 }, { transform: o + " translateY(-110px) rotate(20deg) scale(.7)", opacity: 0, offset: .9 }, { transform: o, opacity: 0 }], { duration: T, fill: "both" });
    } catch { /* 不支持动画就直接换好 */ }
    const clean = () => { made.forEach(e => e.remove()); cards.forEach(c => { if (c) c.style.visibility = ""; }); }, t = setTimeout(clean, T); return () => { clearTimeout(t); clean(); };
  }, [v.step]);
}
/** 操偶师：两个人连着座椅对调 */
function useSeats(v: View, root: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const f = v.fx, box = root.current; if (v.phase !== "told" || f?.k !== "seats" || !box || calm()) return;
    const [a, b] = [f.a, f.b].map(p => box.querySelector<HTMLElement>(`[data-pos="${p}"] .mq-person`)); if (!a || !b) return; const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    try { [[a, q, p], [b, p, q]].forEach(([e, from, to], i) => { const x = (from as DOMRect).left - (to as DOMRect).left, y = (from as DOMRect).top - (to as DOMRect).top, s = (from as DOMRect).width / (to as DOMRect).width; (e as HTMLElement).animate([{ transform: `translate(${x}px,${y}px) scale(${s})`, zIndex: 9 }, { transform: `translate(${x}px,${y - 16}px) scale(${s}) rotate(-6deg)`, offset: .14 }, { transform: `translate(${x / 2}px,${y / 2 + (i ? 46 : -46)}px) scale(1.06) rotate(6deg)`, offset: .5 }, { transform: "translateY(-14px) rotate(-4deg)", offset: .86 }, { transform: "none", zIndex: 9 }], { duration: 1500, easing: "ease-in-out" }); }); } catch { /* 直接换好 */ }
  }, [v.step]);
}
function useSounds(v: View, me: number) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; } const c = v.claim, f = v.fx;
    switch (v.phase) {
      case "act": if (v.who[v.turn] === me) { cue("turn"); buzz(30); } break; case "swap": cue("swap"); break; case "look": cue("look"); break; case "claim": cue("raise"); break;
      case "said": { const last = c ? Array.from({ length: v.n - 1 }, (_, i) => (c.by + 1 + i) % v.n).filter(p => c.said[p] !== null).pop() : undefined; cue(last !== undefined && c!.said[last] ? "object" : "pass"); break; }
      case "poll": if (v.waiting.includes(me)) buzz(20); break; case "reveal": cue("hush"); v.open.forEach((_, i) => cue("card", 620 + i * 230)); cue(v.liars.length < v.open.length ? "truth" : "lie", 700 + v.open.length * 230); break;
      case "fx": if (f?.k === "power") cue(f.role === "judge" ? "gavel" : f.note ? "lie" : ["sorceress", "cheater", "widow"].includes(f.role) ? "magic" : "power"); break;
      case "pick": case "guess": case "peek": if (v.waiting.includes(me)) { cue("turn"); buzz(20); } break; case "show": cue("card"); break;
      case "told": if (f?.k === "seats") cue("seats"); else if (f?.k === "told") { cue("card"); cue(f.ok ? "truth" : "lie", 350); } break; case "fine": cue("gavel"); break; case "over": cue("over"); break;
    }
  }, [v.step]);
}
function useRoom() { const ref = useRef<HTMLDivElement>(null), [size, set] = useState({ w: 0, h: 0 }); useLayoutEffect(() => { const e = ref.current!; const read = () => set({ w: e.clientWidth, h: e.clientHeight }); read(); const o = new ResizeObserver(read); o.observe(e); return () => o.disconnect(); }, []); return [ref, size] as const; }
/** 还剩多少时间：一条往回缩的细线，最后 5 秒变红 */
function Clock({ left, step, all }: { left: number | null; step: number; all: number }) {
  const [end, set] = useState(() => performance.now() + (left ?? 0)), [now, tick] = useState(performance.now()); useEffect(() => { set(performance.now() + (left ?? 0)); }, [step, left]);
  useEffect(() => { if (left === null) return; const t = setInterval(() => tick(performance.now()), 250); return () => clearInterval(t); }, [left === null]); if (left === null) return null; const rest = Math.max(0, end - now);
  return <span className="mq-clock" data-late={rest < 5000 || undefined} aria-label={`还剩 ${Math.ceil(rest / 1000)} 秒`}><i style={{ transform: `scaleX(${Math.min(1, rest / all)})` }}/><b>{Math.ceil(rest / 1000)}</b></span>;
}
export const RoleGrid = ({ roles, pick, chosen, plain }: { roles: Role[]; pick?: (r: Role) => void; chosen?: Role | null; plain?: boolean }) => <ul className="mq-roles">{[...new Set(roles)].map(r => <li key={r}><button type="button" disabled={!pick} aria-pressed={pick ? chosen === r : undefined} data-role={r} onClick={() => { cue("tap"); pick?.(r); }}><img src={mask(r)} alt=""/><span><b>{CARDS[r].name}{r === "peasant" && !plain && <small>两张</small>}</b><small>{CARDS[r].text}</small></span></button></li>)}</ul>;

type Plan2 = { kind: "swap"; at: number | null } | null;
export function Table({ snap, me, go, busy }: { snap: MqSnapshot; me: number; go: (m: Move) => Promise<boolean>; busy: boolean }) {
  const v = snap.view!, root = useRef<HTMLElement>(null), [room, size] = useRoom(), who = namer(snap, me), pos = v.who.indexOf(me);
  // 我被换了座位时，等两个人走到位再转桌子
  const base = useRef(Math.max(0, pos)); if (!(v.phase === "told" && v.fx?.k === "seats") && pos >= 0) base.current = pos;
  const money = useMoney(v, root); useSwap(v, root); useSeats(v, root); useSounds(v, me);
  const [plan, setPlan] = useState<Plan2>(null), [claiming, setClaiming] = useState(false), [role, setRole] = useState<Role | null>(null), [marks, setMarks] = useState<number[]>([]), [real, setReal] = useState<boolean | null>(null), [book, setBook] = useState(false), sent = useRef<{ step: number; real: boolean } | null>(null);
  const [lit, setLit] = useState(false);
  useEffect(() => { setPlan(null); setClaiming(false); setRole(null); setMarks([]); setLit(false); if (v.phase === "reveal") { const t = setTimeout(() => setLit(true), 620 + v.open.length * 230); return () => clearTimeout(t); } }, [v.step]);
  // 真换假换只在这台设备上、只在这一下告诉本人
  useEffect(() => { if (v.phase === "swap" && sent.current && sent.current.step === v.step - 1) setReal(sent.current.real); else if (v.phase !== "swap") setReal(null); }, [v.step]);
  const act = async (m: Move) => { cue("tap"); if ("real" in m && typeof m.real === "boolean") sent.current = { step: v.step, real: m.real }; await go(m); };
  const others = Array.from({ length: v.n - 1 }, (_, i) => (base.current + 1 + i) % v.n), lay: Plan = arrange(others.length, size.w || 360, size.h || 400), mids = v.faces.map((_, i) => i).filter(i => i >= v.n);
  const my = v.waiting.includes(me), acting = my && v.phase === "act", pick = my && v.phase === "pick" ? v.pick : null, c = v.claim, talking = ["claim", "poll", "said"].includes(v.phase) || v.phase === "reveal", f = v.fx;
  const can = (p: number) => !!pick && pick.from.includes(p) || acting && plan?.kind === "swap" && p !== pos;
  const tap = (p: number) => { cue("tap"); if (pick) { setMarks(m => m.includes(p) ? m.filter(x => x !== p) : [...m, p].slice(-pick.count)); setReal(null); } else setPlan({ kind: "swap", at: p }); };
  const marked = (p: number) => marks.includes(p) || plan?.at === p;
  const faceOf = (p: number) => v.phase === "reveal" ? v.open.includes(p) ? v.faces[p] : null : v.faces[p];
  const seat = (p: number, spot?: { x: number; y: number }) => {
    const player = snap.players[v.who[p]], said = c?.said[p], raised = talking && c && (c.by === p || said) ? c.role : f?.k === "power" && v.phase === "fx" && f.by.includes(p) ? f.role : v.phase === "pick" && v.picking!.by === p ? v.picking!.role : null;
    const wrong = lit && v.liars.includes(p), right = lit && v.open.includes(p) && !wrong, turn = v.phase !== "memo" && v.phase !== "over" && v.turn === p, asked = v.phase === "poll" && c!.asking === p || v.guess?.at === p, coins = money.coins[p];
    const Tag = can(p) ? "button" : "div";
    return <Tag key={p} {...(can(p) ? { type: "button" as const, onClick: () => tap(p), "aria-pressed": marked(p) } : {})} className="mq-seat" data-pos={p} data-me={v.who[p] === me || undefined} data-turn={turn || undefined} data-asked={asked || undefined} data-can={can(p) || undefined} data-marked={marked(p) || undefined} data-off={player && !player.online || undefined} data-wrong={wrong || undefined} data-right={right || undefined} data-open={faceOf(p) ? "" : undefined} data-near={coins >= 10 || undefined} style={spot ? { transform: `translate(${spot.x}px,${spot.y}px)`, "--w": lay.w + "px" } as CSSProperties : undefined}>
      <span className="mq-person"><img className="mq-guest" src={guest(v.who[p])} alt=""/><img className="mq-raised" data-on={raised || undefined} src={raised ? mask(raised) : A + "back.webp"} alt=""/></span>
      <Card role={faceOf(p)} tone={right ? "true" : wrong ? "false" : undefined}/>
      <Stack n={coins}/>
      <span className="mq-name"><span>{who(v.who[p])}</span><b key={coins}>{coins}</b></span>
      {talking && v.phase !== "reveal" && said === false && <em className="mq-pass">让过</em>}{talking && said && v.phase !== "reveal" && <em className="mq-pass deny">我才是</em>}{player?.auto && <em className="mq-pass auto">电脑代打</em>}
    </Tag>;
  };
  const [line, sub] = tell(v, who, me, real), big = v.phase === "fx" && f?.k === "power" ? f.role : v.phase === "claim" ? c!.role : null, left = snap.left, all = PACE[v.phase] || 1;
  const others2 = plan?.at !== null && plan?.at !== undefined ? plan.at < v.n ? who(v.who[plan.at]) : "中间的面具" : "";
  return <section className="mq-table" ref={root} data-phase={v.phase} data-step={v.step} data-testid="mq-table" data-picking={!!pick || plan?.kind === "swap" || undefined}>
    <div className="mq-round" ref={room}>
      <div className="mq-center" style={{ left: lay.center.x, top: lay.center.y, width: lay.center.w, height: lay.center.h }}>
        <div className="mq-say" key={v.phase === "act" || v.phase === "memo" ? v.count : v.step} role="status">{big && <img className="mq-show" data-role={big} src={mask(big)} alt=""/>}<b>{line}</b>{sub && <span>{sub}</span>}</div>
        <div className="mq-things">{mids.map(p => can(p) ? <button type="button" key={p} className="mq-mid" data-pos={p} data-can="" data-marked={marked(p) || undefined} onClick={() => tap(p)}><Card role={faceOf(p)}/></button> : <div key={p} className="mq-mid" data-pos={p}><Card role={faceOf(p)}/></div>)}
          <div className="mq-court" aria-label={`法院 ${money.court} 枚`}><img src={A + "tray.webp"} alt=""/>{Array.from({ length: Math.min(12, money.court) }, (_, i) => <i key={i} style={{ "--i": i, left: `${28 + i * 37 % 41}%`, bottom: `${36 + Math.floor(i / 4) * 9 + i * 13 % 7}%` } as CSSProperties}/>)}<b>法院 {money.court}</b></div></div>
      </div>
      <i className="mq-bank"/>
      {size.w > 0 && others.map((p, i) => seat(p, lay.spots[i]))}
    </div>
    <div className="mq-mine">
      {seat(base.current)}
      <div className="mq-panel" data-hot={my || undefined}>
        {my && left !== null && <Clock left={left} step={v.step} all={all}/>}
        {me < 0 ? <p className="mq-wait">你在旁观</p>
          : v.phase === "memo" ? <><p>{v.ready[me] ? `等其他人，${v.ready.filter(Boolean).length} / ${v.n}` : "都看过了就盖上"}</p><button type="button" className="mq-btn main" data-testid="mq-ready" disabled={v.ready[me] || busy} onClick={() => void act({ type: "READY" })}>{v.ready[me] ? "记住了" : "我记住了"}</button></>
          : acting && plan ? <><p>{plan.at === null ? "点一个人，或者点中间的面具" : `和${others2}`}</p>{plan.at === null ? <button type="button" className="mq-btn" onClick={() => setPlan(null)}>不换了</button> : <div className="mq-row"><button type="button" className="mq-btn main" data-testid="mq-real" disabled={busy} onClick={() => void act({ type: "SWAP", at: plan.at!, real: true })}>真的换</button><button type="button" className="mq-btn main" data-testid="mq-fake" disabled={busy} onClick={() => void act({ type: "SWAP", at: plan.at!, real: false })}>假装换</button><button type="button" className="mq-btn slim" onClick={() => setPlan(null)}>返回</button></div>}</>
          : acting ? <div className="mq-acts"><button type="button" className="mq-btn main" data-testid="mq-claim" disabled={busy || v.count < 4 || v.barred.includes(me)} onClick={() => { cue("tap"); setClaiming(true); }}><b>我是……</b><small>说出角色，用它的本事</small></button><button type="button" className="mq-btn" data-testid="mq-swap" disabled={busy} onClick={() => { cue("tap"); setPlan({ kind: "swap", at: null }); }}><b>换面具</b><small>真换或假换</small></button><button type="button" className="mq-btn" data-testid="mq-look" disabled={busy || v.count < 4} onClick={() => void act({ type: "LOOK" })}><b>看自己的</b><small>偷偷看一眼</small></button></div>
          : my && v.phase === "look" ? <><p>只有你看得到</p><button type="button" className="mq-btn main" data-testid="mq-done" disabled={busy} onClick={() => void act({ type: "DONE" })}>盖回去</button></>
          : my && v.phase === "poll" ? <div className="mq-row"><button type="button" className="mq-btn deny" data-testid="mq-deny" disabled={busy} onClick={() => void act({ type: "SAY", deny: true })}>我才是{CARDS[c!.role].name}</button><button type="button" className="mq-btn" data-testid="mq-pass" disabled={busy} onClick={() => void act({ type: "SAY", deny: false })}>让过</button></div>
          : talking && v.phase !== "reveal" && c && pos >= 0 && pos !== c.by && c.said[pos] === null ? <><p>先想好，轮到你时自动说</p><div className="mq-row"><button type="button" className="mq-btn deny" aria-pressed={v.pre === true} data-testid="mq-pre-deny" onClick={() => void act({ type: "PRE", deny: v.pre === true ? null : true })}>我才是{CARDS[c.role].name}</button><button type="button" className="mq-btn" aria-pressed={v.pre === false} data-testid="mq-pre-pass" onClick={() => void act({ type: "PRE", deny: v.pre === false ? null : false })}>让过</button></div></>
          : pick ? <><p>{marks.length < pick.count ? pick.count > 1 ? `点两个人${marks.length ? "，还差一个" : ""}` : "点一个人" : marks.map(p => who(v.who[p])).join("和")}</p><div className="mq-row">{marks.length === pick.count && (pick.real ? [["真的换", true], ["假装换", false]].map(([t, r]) => <button type="button" key={t as string} className="mq-btn main" data-testid={r ? "mq-real" : "mq-fake"} disabled={busy} onClick={() => void act({ type: "PICK", at: marks, real: r as boolean })}>{t}</button>) : pick.hide ? [1, 2, 3].map(h => <button type="button" key={h} className="mq-btn main" data-testid={"mq-hide-" + h} disabled={busy} onClick={() => void act({ type: "PICK", at: marks, hide: h })}>藏 {h} 枚</button>) : <button type="button" className="mq-btn main" data-testid="mq-ok" disabled={busy} onClick={() => void act({ type: "PICK", at: marks })}>就选{marks.map(p => who(v.who[p])).join("和")}</button>)}{pick.skip && <button type="button" className="mq-btn" data-testid="mq-skip" disabled={busy} onClick={() => void act({ type: "SKIP" })}>不换</button>}</div></>
          : my && v.phase === "peek" ? <><p>只有你看得到这两张</p><div className="mq-row"><button type="button" className="mq-btn main" data-testid="mq-real" disabled={busy} onClick={() => void act({ type: "PEEK", real: true })}>真的换</button><button type="button" className="mq-btn main" data-testid="mq-fake" disabled={busy} onClick={() => void act({ type: "PEEK", real: false })}>假装换</button></div></>
          : my && v.phase === "guess" ? v.guess!.role === "gamer" ? <><p>猜中归你，猜错归{who(v.who[v.guess!.by])}</p><div className="mq-row">{[1, 2, 3].map(h => <button type="button" key={h} className="mq-btn main" data-testid={"mq-guess-" + h} disabled={busy} onClick={() => void act({ type: "GUESS", n: h })}>{h} 枚</button>)}</div></> : <><p>猜错付 4 枚</p><button type="button" className="mq-btn main" data-testid="mq-guess" onClick={() => setClaiming(true)}>选一个角色</button></>
          : <p className="mq-wait">{v.phase === "act" ? v.barred.includes(me) && (v.turn + 1) % v.n === pos ? "你的面具亮过" : "想想自己现在是谁" : " "}</p>}
        <button type="button" className="mq-book" data-testid="mq-book" onClick={() => { cue("tap"); setBook(true); }}>{v.roles.length} 张面具<img src={mask(v.roles[0])} alt=""/><img src={mask(v.roles[1])} alt=""/><img src={mask(v.roles[2])} alt=""/></button>
      </div>
    </div>
    <div className="mq-air" aria-hidden="true"/>
    {claiming && (acting || my && v.phase === "guess") && <Sheet title={v.phase === "guess" ? "你觉得自己是谁" : "你要说自己是谁"} close={() => { setClaiming(false); setRole(null); }}><RoleGrid roles={v.roles} chosen={role} pick={setRole}/><div className="mq-stick"><button type="button" className="mq-btn main" data-testid="mq-say-role" disabled={!role || busy} onClick={() => void act(v.phase === "guess" ? { type: "GUESS", role: role! } : { type: "CLAIM", role: role! })}>{role ? `我是${CARDS[role].name}` : "选一个"}</button></div></Sheet>}
    {book && <Sheet title={`这局的 ${v.roles.length} 张面具`} close={() => setBook(false)}><RoleGrid roles={v.roles}/></Sheet>}
  </section>;
}
