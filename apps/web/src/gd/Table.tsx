import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointer } from "react";
import { beats, plays, power, rank, sorted, weigh, wild, type Play } from "../../../../packages/guandan/src/cards.ts";
import { giveable, spot, teamOf, ways, type News } from "../../../../packages/guandan/src/engine.ts";
import { neat, worth } from "../../../../packages/guandan/src/sort.ts";
import { FACES, PHRASES, spanOf, TOSSES, type GdAction, type GdSnapshot } from "../../../../packages/guandan/src/protocol.ts";
import { haptic, rejectFeedback } from "../feel/index.ts";
import { Back, Face, nameOf, src } from "./Card.tsx";
import { Stage } from "./fx.ts";
import { fan, frame, spread, type At } from "./layout.ts";
import { Icon, Seg, Sheet, useSeconds } from "./parts.tsx";
import { Score } from "./Score.tsx";
import { cue } from "./sfx.ts";
import { lvl, place, say, short, stamp } from "./words.ts";

type Pad = { l: number; r: number; b: number };
export interface TableProps { snap: GdSnapshot; me: number; go: (a: GdAction) => Promise<boolean>; busy: boolean; host: boolean; party: boolean; menu: () => void; back: () => void; w: number; h: number; pad: Pad; tilt: (() => void) | null; tilted: boolean }
type Laid = At & { zone: "hand" | "table"; face?: number; from?: { x: number; y: number; s?: number }; wait?: number };
const put = (c: { x: number; y: number; s?: number; r?: number }, w: number, h: number, lift = 0) => `translate3d(${(c.x - w / 2).toFixed(1)}px, ${(c.y - h / 2 - lift).toFixed(1)}px, 0) rotate(${c.r ?? 0}deg) scale(${(c.s ?? 1).toFixed(4)})`;
/** 长句子只在逗号后面换行 */
const clauses = (t: string) => t.split(/(.*?，)/).filter(Boolean).map((x, i) => <i key={i}>{x}</i>);
const quiet = () => { try { return localStorage.getItem("gd-quiet") === "1"; } catch { return false; } };
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const OWN: Record<string, number> = { "电脑·丸子": 8, "电脑·老周": 1, "电脑·卷毛嫂": 2, "电脑·小赵": 4, "电脑·掌柜的": 6, "电脑·大厨": 7, "电脑·陈老师": 3 };
/** 头像：电脑各有各的脸，真人按座位拿剩下的，同一桌不重样 */
export const faceOf = (players: { name: string }[], i: number) => { const used = new Set(players.map(p => OWN[p.name])), free = [5, 4, 2, 8, 3, 7, 1, 6].filter(k => !used.has(k)); return src("b" + (OWN[players[i]?.name ?? ""] ?? free[players.slice(0, i).filter(p => !OWN[p.name]).length % free.length])); };

export function Table({ snap, me, go, busy, host, party, menu, back, w, h, pad, tilt, tilted }: TableProps) {
  const v = snap.view!, n = v.n, lv = v.level, f = useMemo(() => frame(w, h, n, pad), [w, h, n, pad.l, pad.r, pad.b]), root = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null), canvas = useRef<HTMLCanvasElement>(null), sheet = useRef<HTMLDivElement>(null);
  const base = me >= 0 ? spot(v, me) : 0, off = (p: number) => (spot(v, p) - base + n) % n, name = (p: number) => p === me ? "你" : short(snap.players[p]?.name ?? ""), mine = me >= 0 ? teamOf(v, me) : 0;
  const [sel, setSel] = useState<number[]>([]), [mode, setMode] = useState<"rank" | "set">("rank"), [locks, setLocks] = useState<number[][]>([]), [ask, setAsk] = useState<Play[] | null>(null), [pend, setPend] = useState<{ step: number; play: Play } | null>(null), [hint, setHint] = useState(-1), [talk, setTalk] = useState(false), [chat, setChat] = useState<"say" | "face">("say"), [memoOn, setMemo] = useState(false), [show, setShow] = useState<{ text: string; tone: string; key: number; art?: string } | null>(null), [bub, setBub] = useState<Record<number, { text: string; key: number; tone?: string; img?: string }>>({}), [flights, setFlights] = useState<{ key: number; card: number | null; from: number; to: number }[]>([]), [late, setLate] = useState(false), [aim, setAim] = useState<number | null>(null), [thrown, setThrown] = useState(0), [lift, setLift] = useState<"" | "low" | "ready">(""), [dealt, setDealt] = useState(0);
  const seen = useRef<number | null>(null), timers = useRef(new Set<number>()), later = (ms: number, fn: () => void) => { const t = window.setTimeout(() => { timers.current.delete(t); fn(); }, ms); timers.current.add(t); };
  const sent = pend && pend.step === v.step ? pend.play : null, hand = useMemo(() => sent ? v.hand_.filter(c => !sent.cards.includes(c)) : v.hand_, [v.hand_.join(), sent]), myTurn = v.phase === "play" && v.turn === me && !sent, giving = v.phase === "gift" && v.gifts.some(g => g.to === me && g.back === null), done = v.phase === "score" || v.phase === "over", can = useMemo(() => myTurn ? plays(hand, lv, v.last?.play ?? null, v.decks) : [], [myTurn, hand, v.step]), allow = useMemo(() => giving ? new Set(giveable(hand, lv)) : null, [giving, hand]);
  const auto = snap.players[me]?.auto, seconds = useSeconds(snap.wait?.seconds, v.step + ":" + v.phase + (snap.wait?.offline ?? "")), hot = seconds <= 5 && seconds > 0;

  // 手牌怎么排：先是自己归好的堆，剩下的按点数，或者按牌型
  const cols = useMemo(() => {
    const keep = locks.map(l => l.filter(c => hand.includes(c))).filter(l => l.length), used = new Set(keep.flat()), rest = hand.filter(c => !used.has(c));
    if (mode === "set") { const sets = [...neat(rest, lv, v.decks).sets].sort((a, b) => power(b, v.decks) - power(a, v.decks) || b.cards.length - a.cards.length || b.key - a.key); return [...keep, ...sets.map(p => p.k === "run" || p.k === "flush" || p.k === "tube" || p.k === "plate" ? [...p.cards].reverse() : p.cards)]; }
    const by = new Map<number, number[]>(); for (const c of sorted(rest, lv)) { const k = wild(c, lv) ? 99 : weigh(c, lv); by.set(k, [...by.get(k) ?? [], c]); } return [...keep, ...by.values()];
  }, [hand, locks, mode, lv]);
  const laid = useMemo(() => {
    const out: Laid[] = fan(cols, f).map(a => ({ ...a, zone: "hand" }));
    const row = v.round.map((q, p) => p === me && sent ? sent : q); let z = 20; row.forEach((q, p) => { if (!q || q === "pass" || p === me && (myTurn || giving) && v.last?.by !== me) return; const o = off(p), seat = f.seats[o]; spread(q.cards, f.plays[o], f, p === v.last?.by ? 90 : z).forEach((a, i) => out.push({ ...a, zone: "table", face: q.face[i], from: p === me ? undefined : { x: seat.x, y: seat.y, s: .3 } })); z += 14; });
    return out;
  }, [cols, f, v.step, v.round, sent, myTurn, giving, me]);

  useEffect(() => { const c = canvas.current, b = root.current; if (!c || !b) return; const s = new Stage(c, sheet.current!); s.size(w, h); stage.current = s; return () => { s.stop(); stage.current = null; timers.current.forEach(clearTimeout); timers.current.clear(); }; }, []);
  useLayoutEffect(() => stage.current?.size(w, h), [w, h]);
  useEffect(() => { setSel(s => s.filter(c => hand.includes(c))); setHint(-1); setAsk(null); }, [hand.length, v.step]);
  useEffect(() => { setLocks([]); setSel([]); }, [v.hand, snap.match]);
  useEffect(() => { if (pend && pend.step !== v.step) setPend(null); }, [v.step]);
  useEffect(() => { if (hot && (myTurn || giving)) cue("tick"); }, [seconds]);
  const bubble = (p: number, text: string, ms = 1500, tone?: string, img?: string) => { const key = Math.random(); setBub(b => ({ ...b, [p]: { text, key, tone, img } })); later(ms, () => setBub(b => b[p]?.key === key ? { ...b, [p]: undefined! } : b)); };
  const shout = (text: string, tone: string, ms: number, art?: string) => { const key = Math.random(); setShow({ text, tone, key, art }); later(ms, () => setShow(s => s?.key === key ? null : s)); };

  // 桌上发生的事，一件件演
  const tellNews = (q: News) => {
    const o = q.by >= 0 ? off(q.by) : 0, seat = f.seats[o], at = f.plays[o], s = stage.current;
    switch (q.k) {
      case "deal": cue("deal"); setDealt(d => d + 1); break;
      case "resist": cue("resist"); shout("抗贡", "red", 1700, "resist"); bubble(q.by, "大王都在我们这儿", 2200); break;
      case "pay": case "give": { const key = q.id; later(q.k === "pay" ? 0 : 60, () => cue("gift")); setFlights(x => [...x, { key, card: q.card ?? null, from: q.by, to: q.to! }]); later(1250, () => setFlights(x => x.filter(y => y.key !== key))); bubble(q.by, q.k === "pay" ? `进贡 ${nameOf(q.card! % 54)}` : q.card === undefined ? "还了一张" : `还 ${nameOf(q.card % 54)}`, 1900); break; }
      case "pass": cue("pass"); bubble(q.by, "不要", 1100, "pass"); break;
      case "play": {
        const p = q.play!, force = power(p, v.decks), width = f.tw * (1 + (p.cards.length - 1) * .56), x = at.side === 0 ? at.x : at.x + at.side * width / 2, big = stamp(p, v.decks);
        if (force) { cue(force >= 10.5 ? "kings" : force === 5.5 ? "flush" : force >= 6 ? "big" : "bomb"); s?.bomb(force, seat, { x, y: at.y }, f.tw); shout(big, force >= 10.5 ? "king" : force >= 5.5 ? "gold" : "red", force >= 10.5 ? 2400 : 1350); haptic("turn"); }
        else { cue(p.k === "run" ? "run" : p.k === "tube" ? "tube" : p.k === "plate" ? "plate" : q.by === me ? "play" : "other"); later(130, () => { s?.puff(x, at.y + f.tw * .5, width); if (big) { s?.sweep(x, at.y + f.tw * .95, width, p.k === "plate" ? "#c8372d" : undefined); if (p.k === "plate") s?.shake(5, 220); } }); }
        if (q.left && q.left <= 10 && q.left + p.cards.length > 10) { later(420, () => cue("ten")); bubble(q.by, `还剩 ${q.left} 张`, 2000); } else if (!force) bubble(q.by, say(p, v.decks), 1300); break; }
      case "wind": cue("wind"); shout("接风", "green", 1100, "wind"); bubble(q.by, `接${name(q.to!)}的风`, 1500); break;
      case "out": cue(q.n === 1 ? "first" : "out"); shout(`${name(q.by)}  ${place(q.n! - 1, n)}`, q.n === 1 ? "gold" : "plain", 1400, q.n === 1 ? "first" : undefined); break;
      default: break;
    }
  };
  useEffect(() => {
    if (seen.current === null) { seen.current = v.hand === 1 && v.seq <= 6 ? 0 : v.seq; } const fresh = v.news.filter(q => q.id > seen.current!); seen.current = v.seq; let at = 0;
    if (document.hidden) { setLate(false); return; } for (const q of fresh) { if (at) later(at, () => tellNews(q)); else tellNews(q); at += q.k === "deal" ? 1500 : q.k === "play" ? Math.max(120, spanOf(q, v.decks) - 150) : q.k === "win" ? 0 : spanOf(q, v.decks) * .8; }
    // 最后一手演完，再翻出这一副的结果
    if (fresh.some(q => q.k === "end")) { setLate(true); later(Math.max(900, at - 600), () => setLate(false)); }
  }, [v.seq]);
  const lastTurn = useRef(-1); useEffect(() => { if (myTurn && lastTurn.current !== v.step) { lastTurn.current = v.step; later(180, () => cue("turn")); } }, [myTurn, v.step]);
  // 扔东西的小盘：扔完等一会儿自己收起来，不挡牌桌
  useEffect(() => { if (aim === null) return; const t = setTimeout(() => setAim(null), thrown ? 2200 : 6000); return () => clearTimeout(t); }, [aim, thrown]); useEffect(() => { if (aim === null) setThrown(0); }, [aim]);
  const said = useRef<number | null>(null); useEffect(() => { const last = snap.chat.at(-1)?.id ?? 0; if (said.current !== null) for (const l of snap.chat) if (l.id > said.current) {
      if (l.k === "toss") { const t = TOSSES[l.n], from = f.seats[off(l.seat)], to = f.seats[off(l.to!)]; if (!t || quiet() && l.seat !== me) continue; cue("fling"); stage.current?.toss(t.k, from, to, f.face, () => { cue(t.k); const el = root.current?.querySelector(`.gd-seat[data-o="${off(l.to!)}"] .gd-ava`); if (l.n < 3) el?.animate([0, -9, 8, -6, 4, 0].map(x => ({ transform: `translateX(${x}px) rotate(${x * .9}deg)` })), 340); else el?.animate([{ transform: "scale(1)" }, { transform: "scale(1.14)" }, { transform: "scale(1)" }], 320); if (l.to === me) haptic("turn"); }); }
      else if (l.k === "face") { if (FACES[l.n] && (!quiet() || l.seat === me)) { bubble(l.seat, FACES[l.n].name, 2600, "face", FACES[l.n].k); cue("say"); } }
      else { bubble(l.seat, PHRASES[l.n], 2600, "say"); cue("say"); }
    } said.current = last; }, [snap.chat]);

  // 选牌：点一下选一张，按住划过去选一片
  const drag = useRef<{ on: boolean; seen: Set<number>; first: number[]; moved: boolean; /** 按在已经选好的牌上：往上拖是出牌，横着划是取消，松手是放下这一张 */ hold?: number; x: number; y: number; up?: boolean } | null>(null);
  const slide = (x: number, y: number) => { root.current?.style.setProperty("--dx", x.toFixed(1) + "px"); root.current?.style.setProperty("--dy", y.toFixed(1) + "px"); }, drop = () => { slide(0, 0); setLift(""); };
  const cardAt = (e: RPointer) => { const t = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-hand]"); return t && root.current?.contains(t) ? Number(t.dataset.hand) : null; };
  const touch = (id: number) => { const d = drag.current; if (!d || d.seen.has(id) || allow && !allow.has(id)) return; d.seen.add(id); if (d.seen.size > 1) d.moved = true; if (allow) { setSel([id]); cue("pick"); return; } setSel(s => d.on ? s.includes(id) ? s : [...s, id] : s.filter(x => x !== id)); cue(d.on ? "pick" : "off"); };
  const down = (e: RPointer) => { if (e.button || drag.current) return; if (aim !== null && !(e.target as HTMLElement).closest("button, [data-keep]")) setAim(null); const id = cardAt(e); if (id === null) { if ((e.target as HTMLElement).closest("button, [data-keep]")) return; if (sel.length) { setSel([]); cue("off"); } return; } drag.current = { on: !sel.includes(id), seen: new Set(), first: sel, moved: false, x: e.clientX, y: e.clientY, hold: sel.includes(id) ? id : undefined }; try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* 已经松手 */ } if (drag.current.hold === undefined) touch(id); };
  const touchOff = (id: number) => { setSel(s => s.filter(x => x !== id)); cue("off"); };
  const over = (e: RPointer) => { const d = drag.current; if (!d) return;
    if (d.hold !== undefined) { const a = e.clientX - d.x, b = e.clientY - d.y, x = tilted ? b : a, y = tilted ? -a : b; if (!d.up) { if (y < -9 && -y > Math.abs(x)) { d.up = true; cue("off"); } else if (Math.hypot(x, y) > 12) { const id = d.hold; d.hold = undefined; touch(id); } else return; } if (d.up) { slide(x * .9, Math.min(8, y)); const now = y < -f.ch * .55 ? "ready" : "low"; if (now !== lift) { if (now === "ready" && (fits.length || giving)) { haptic("tap"); cue("pick"); } setLift(now); } return; } } const id = cardAt(e); if (id !== null) touch(id); };
  const up = () => { const d = drag.current; drag.current = null;
    if (d?.up) { const ok = lift === "ready"; drop(); if (ok) { if (giving) give(); else if (fits.length) press(); else if (myTurn) { cue("bad"); rejectFeedback(shape || "还不能出"); } } return; } if (d?.hold !== undefined) { d.on = false; touchOff(d.hold); return; }
    if (!d?.moved || !d.on || d.first.length || !myTurn) return;
    // 划了一片：里面要是有能出的牌，就自动挑出来
    const own = [...d.seen]; if (ways(v, own).length) return; const fit = plays(own, lv, v.last?.play ?? null, v.decks).filter(p => p.cards.length > 2 && (p.cards.length >= own.length - 4)).sort((a, b) => b.cards.length - a.cards.length || Number(!!power(a, v.decks)) - Number(!!power(b, v.decks)) || a.key - b.key)[0]; if (fit) setSel(fit.cards); };

  // 提示：先给拆牌最少的，再点换下一手
  const hints = useMemo(() => { if (!can.length) return []; const full = neat(hand, lv, v.decks).cost; return can.map(p => ({ p, d: neat(hand.filter(c => !p.cards.includes(c)), lv, v.decks).cost - full + (v.last ? 0 : worth(p, lv, v.decks) * .2 - p.cards.length * .06) + (power(p, v.decks) ? .8 : 0) })).sort((a, b) => a.d - b.d).slice(0, 12).map(x => x.p); }, [can]);
  const tip = () => { if (!hints.length) return; const i = (hint + 1) % hints.length; setHint(i); setSel(hints[i].cards); cue("pick"); };
  const fits = useMemo(() => myTurn && sel.length ? ways(v, sel) : [], [sel, myTurn, v.step]), shape = sel.length && myTurn && !fits.length ? plays(sel, lv, null, v.decks).some(p => p.cards.length === sel.length) ? "压不住" : "凑不成牌型" : "";
  const throwIt = async (pick: number) => { const p = fits[pick]; if (!p || busy) return; setAsk(null); setPend({ step: v.step, play: p }); setSel([]); haptic("tap"); const ok = await go({ type: "PLAY", cards: p.cards, pick: ways(v, p.cards).findIndex(q => q.k === p.k && q.key === p.key) }); if (!ok) { setPend(null); setSel(p.cards); } };
  const press = () => fits.length > 1 ? (cue("tap"), setAsk(fits)) : void throwIt(0), skip = () => { setSel([]); void go({ type: "PASS" }); }, give = () => { if (sel.length === 1) void go({ type: "GIVE", card: sel[0] }); };
  useEffect(() => { const key = (e: KeyboardEvent) => { if ((e.target as HTMLElement).closest("input, [role=dialog]") || e.repeat) return; if (e.code === "Space" || e.key === "Enter") { if ((e.target as HTMLElement).tagName === "BUTTON" && e.code === "Space") return; e.preventDefault(); if (giving) give(); else if (myTurn && fits.length) press(); } else if (e.key === "Tab" && myTurn) { e.preventDefault(); tip(); } else if (e.key === "Escape" && myTurn && v.last && !sel.length) skip(); else if (e.key === "Escape") setSel([]); }; addEventListener("keydown", key); return () => removeEventListener("keydown", key); });
  // 一手都压不住时，过一会儿自动不要
  const stuck = myTurn && !!v.last && !can.length, skipRef = useRef(skip); skipRef.current = skip; useEffect(() => { if (!stuck || auto) return; const t = setTimeout(() => skipRef.current(), 2600); return () => clearTimeout(t); }, [stuck, v.step, auto]);

  const grouped = locks.findIndex(l => l.length && sel.length === l.filter(c => hand.includes(c)).length && sel.every(c => l.includes(c))), group = () => { cue("sort"); if (grouped >= 0) setLocks(l => l.filter((_, i) => i !== grouped)); else setLocks(l => [...l.map(x => x.filter(c => !sel.includes(c))).filter(x => x.length), sorted(sel, lv)]); setSel([]); };
  const waitText = v.phase === "gift" ? giving ? `挑一张还给${name(v.gifts.find(g => g.to === me && g.back === null)!.from)}，只能还 10 或更小的` : `等${v.gifts.filter(g => g.back === null).map(g => name(g.to)).join("、")}还牌` : done ? "" : snap.wait?.offline != null ? `等${name(snap.wait.offline)}回来` : myTurn ? v.last ? stuck ? "没有牌压得住" : `要压过${name(v.last.by)}` : "你先出，出什么都行" : v.turn === me ? "" : `等${name(v.turn)}出牌`;
  const cue2 = lift && (giving || myTurn) ? lift === "ready" ? shape ? shape : "松手就出" : "往上拖，松手就出" : "";
  const vars = { "--w": f.cw + "px", "--h": f.ch + "px", "--tw": f.tw + "px", "--face": f.face + "px", "--bar": f.bar + "px" } as CSSProperties, up_ = v.opts.mode !== "turn", them = 1 - mine;
  return <div className="gd-table" ref={root} style={vars} data-wide={f.wide || undefined} data-big={f.big || undefined} data-six={n === 6 || undefined} data-lift={lift || undefined} data-fit={giving || !!fits.length || undefined} data-tight={!f.wide && w < 420 || undefined} onPointerDown={down} onPointerMove={over} onPointerUp={up} onPointerCancel={() => { drag.current = null; drop(); }}>
    <div className="gd-sheet0" ref={sheet}>
      <div className="gd-cloth" aria-hidden="true"/>
      <div className="gd-mid" style={{ left: f.mid.x, top: f.mid.y }} aria-hidden="true"><b>{lvl(lv)}</b><span>这副打 {lvl(lv)}</span></div>
      {v.ring.map(p => { const o = off(p), s = f.seats[o], pl = snap.players[p], on = v.waits.includes(p) && !done, out = v.out.indexOf(p), team = teamOf(v, p), left = v.left[p], b = bub[p]; return <div key={p} className="gd-seat" data-o={o} data-on={on || undefined} data-team={team === mine ? "us" : "foe"} data-off={!pl?.online || undefined} data-side={s.x < w * .3 ? "l" : s.x > w * .7 ? "r" : "c"} data-out={!done && out >= 0 || undefined} style={{ transform: `translate(${s.x}px, ${s.y}px)` }}>
        <span className="gd-ava"><img src={faceOf(snap.players, p)} alt="" draggable={false}/>{on && snap.wait && <svg className="gd-clock" viewBox="0 0 100 100" data-hot={hot || undefined} aria-hidden="true"><circle cx="50" cy="50" r="47" pathLength="100" style={{ strokeDashoffset: 100 - 100 * Math.min(1, seconds / Math.max(1, snap.wait.total)) }}/></svg>}{on && <i className="gd-sec" data-hot={hot || undefined}>{Math.min(seconds, snap.wait?.total ?? seconds)}</i>}</span>
        <span className="gd-tag"><b>{p === me ? "我" : short(pl?.name ?? "")}</b>{pl?.auto ? <small>托管中</small> : !pl?.online ? <small>掉线了</small> : null}</span>
        {!done && p !== me && out < 0 && <span className="gd-left" data-few={left !== null && left <= 10 || undefined}><Back/><b>{left ?? "多"}</b></span>}
        {!done && out >= 0 && <span className="gd-medal" data-first={out === 0 || undefined}>{place(out, n)}</span>}
        {b && <span className="gd-bub" key={b.key} data-tone={b.tone} role="status">{b.img ? <img src={src(b.img)} alt={b.text} draggable={false}/> : b.tone === "say" ? clauses(b.text) : b.text}</span>}{me >= 0 && p !== me && <button type="button" className="gd-poke" aria-label={`朝${short(pl?.name ?? "")}扔东西`} data-testid="gd-poke" onClick={() => { cue("tap"); setAim(aim === p ? null : p); }}/>}</div>; })}
      <Cards raise={!!lift} laid={laid} f={{ ...f }} sel={sel} allow={allow} lv={lv} deal={dealt} pile={f.pile} dim={!!auto || v.phase === "gift" && !giving} lift={f.ch * .13}/>
      {flights.map(x => <Flight key={x.key} card={x.card} from={f.seats[off(x.from)]} to={f.seats[off(x.to)]} mid={f.mid} f={f} lv={lv}/>)}
      {v.mateHand.map((m, i) => <div key={m.who} className="gd-mate" style={{ top: f.hand.y + (f.wide ? 20 : 34) + i * (f.tw * 1.42 + 30), left: f.hand.x, width: f.hand.w }}><small>{name(m.who)}手里的牌</small><div>{m.cards.map(c => <Face key={c} kind={c % 54} lv={lv}/>)}</div></div>)}
      {show?.tone === "king" && <div className="gd-shade" key={"s" + show.key} aria-hidden="true"/>}
      <canvas ref={canvas} className="gd-fx" aria-hidden="true"/>
      {show && <div className="gd-shout" key={show.key} style={{ "--most": ((w - 20) / (Array.from(show.text).length * 1.04 + .3)).toFixed(1) + "px" } as CSSProperties} data-tone={show.tone} data-art={show.art} role="status">{show.art && <img src={src(show.art)} alt="" draggable={false}/>}<b>{Array.from(show.text).map((c, i) => <i key={i} style={{ "--i": i } as CSSProperties}>{c}</i>)}</b></div>}
    </div>

    <header className="gd-bar" data-keep style={{ paddingLeft: pad.l + 8, paddingRight: pad.r + 8 }}><button type="button" className="gd-round" aria-label="回大厅" onClick={back} hidden={party}><Icon k="back"/></button>
      <button type="button" className="gd-lv" data-testid="gd-score" onClick={() => { cue("tap"); setMemo(!memoOn); }} aria-label="看比分和记牌">{up_ ? <><span data-on={v.host === mine || undefined}><small>我们</small><b>{lvl(v.lv[mine])}</b></span><span data-foe data-on={v.host === them || undefined}><small>他们</small><b>{lvl(v.lv[them])}</b></span></> : <span><small>我的分</small><b>{me >= 0 ? v.points[me] : 0}</b></span>}<em>第 {v.hand}{v.opts.hands ? "/" + v.opts.hands : ""} 副</em></button>
      <span className="gd-gap"/>{tilt && <button type="button" className="gd-round" data-wide onClick={tilt} data-testid="gd-tilt"><Icon k="turn"/>{tilted ? "竖着玩" : "横着玩"}</button>}<button type="button" className="gd-round" aria-label="菜单" onClick={() => { cue("tap"); menu(); }}><Icon k="menu"/></button></header>
    {memoOn && <div className="gd-memo" data-keep style={{ top: f.bar + 6, left: pad.l + 8 }} role="dialog" aria-label="记牌器">{v.gone ? <><b>第 {v.hand} 副，外面还有几张</b><div>{[17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2].filter(r => r !== lv).map(r => { const k = r === 15 ? lv : r, left = v.decks * (k > 15 ? 1 : 4) - v.gone![k] - hand.filter(c => rank(c) === k).length - (sent?.cards.filter(c => rank(c) === k).length ?? 0); return <span key={r} data-none={!left || undefined} data-many={left >= 4 || undefined}><i>{r === 17 ? "大" : r === 16 ? "小" : lvl(k)}</i><b>{left}</b></span>; })}</div></> : <b>这一局没开记牌器</b>}</div>}

    {!done && me >= 0 && <div className="gd-acts" data-keep style={{ left: f.wide ? w / 2 : (w + f.face + 22) / 2, top: f.acts }}>
      {auto ? <button type="button" className="gd-go" data-testid="gd-take" onClick={() => void go({ type: "AUTO", on: false })}>电脑在替你打，点一下接回来</button>
        : myTurn ? <>{v.last && <button type="button" className="gd-no" data-testid="gd-pass" disabled={busy} onClick={skip}>{stuck ? "要不起" : "不要"}</button>}{!stuck && <button type="button" className="gd-alt" data-testid="gd-hint" onClick={tip}>提示</button>}{!stuck && <button type="button" className="gd-go" data-testid="gd-play" disabled={busy || !fits.length} onClick={press}>{shape || (fits.length ? "出牌" : "选好再出")}</button>}</>
        : giving ? <button type="button" className="gd-go" data-testid="gd-give" disabled={busy || sel.length !== 1} onClick={give}>{sel.length ? `还 ${nameOf(sel[0] % 54)}` : "点一张牌来还"}</button> : null}
      {(cue2 || waitText) && !auto && !show && <p className="gd-hint" role="status">{cue2 || waitText}</p>}</div>}
    {!done && me >= 0 && hand.length > 0 && <div className="gd-tools" data-keep style={f.wide ? { left: pad.l + 6, bottom: pad.b + 4 } : { right: 8, top: f.acts - 104 }} data-hidden={undefined}>
      {sel.length > 1 && !allow ? <button type="button" className="gd-tool" data-testid="gd-group" onClick={group}><Icon k="group"/>{grouped >= 0 ? "拆开" : "归堆"}</button> : <button type="button" className="gd-tool" data-testid="gd-sort" onClick={() => { cue("sort"); setLocks([]); setMode(mode === "rank" ? "set" : "rank"); }}><Icon k="sort"/>{mode === "rank" ? "理牌" : "按点"}</button>}
      <button type="button" className="gd-tool" aria-label="说句话" onClick={() => { cue("tap"); setTalk(true); }}><Icon k="say"/>{f.wide ? "" : "说话"}</button></div>}

    {aim !== null && me >= 0 && (() => { const s = f.seats[off(aim)], side = f.wide && s.x < w * .3 ? 1 : f.wide && s.x > w * .7 ? -1 : 0, box = side && h > 380, W = box ? 196 : Math.min(w - 12, 372), H = box ? 142 : 68, left = Math.max(pad.l + 6, Math.min(w - pad.r - W - 6, side ? s.x + side * (f.face / 2 + 14) - (side < 0 ? W : 0) : s.x - W / 2)), top = Math.max(f.bar - 2, Math.min(h - H - 8, box ? s.y - H / 2 : f.wide ? Math.min(s.y + f.face / 2 + 26, f.acts - 30 - H) : f.seats[1].y + f.face / 2 + 28)); return <div className="gd-aim" data-row={!box || undefined} data-keep style={{ left, top, width: W, height: H }} role="dialog" aria-label={`朝${name(aim)}扔`}>{TOSSES.map((t, i) => <button type="button" key={t.k} aria-label={t.name} onClick={() => { setThrown(k => k + 1); void go({ type: "TOSS", n: i, to: aim }); }}><img src={src(t.k)} alt="" draggable={false}/><small>{t.name}</small></button>)}</div>; })()}
    {ask && <Sheet title="这几张当什么出" close={() => setAsk(null)}><div className="gd-ways">{ask.map((p, i) => <button type="button" key={p.k + p.key} onClick={() => void throwIt(i)}><span>{p.face.map((k, j) => <Face key={j} kind={p.cards[j] % 54} as={k} lv={lv}/>)}</span><b>{say(p, v.decks)}</b></button>)}</div></Sheet>}
    {talk && <Sheet title="说句话" close={() => setTalk(false)} wide={f.wide}><div className="gd-stack"><Seg label="说话还是表情" list={[["say", "互动话"], ["face", "表情"]]} on={chat} set={k => { cue("tap"); setChat(k); }}/>{chat === "say" ? <div className="gd-says">{PHRASES.map((t, i) => <button type="button" key={t} className="gd-alt" aria-label={t} onClick={() => { setTalk(false); void go({ type: "SAY", n: i }); }}><span>{clauses(t)}</span></button>)}</div>
      : <div className="gd-moods">{FACES.map((t, i) => <button type="button" key={t.k} aria-label={t.name} onClick={() => { setTalk(false); void go({ type: "FACE", n: i }); }}><img src={src(t.k)} alt="" draggable={false}/><small>{t.name}</small></button>)}</div>}<p className="gd-hint">点别人的头像，可以扔粑粑、送咖啡</p></div></Sheet>}
    {done && !late && !(seen.current !== null && v.news.some(q => q.k === "end" && q.id > seen.current!)) && <Score snap={snap} me={me} go={go} busy={busy} host={host} party={party} seconds={seconds} w={w} h={h} cheer={() => stage.current?.confetti()}/>}
  </div>;
}

/** 所有牌都在这一层：同一张牌从手里到桌上再到收走，一直是同一个东西在动 */
function Cards({ raise, laid, f, sel, allow, lv, deal, pile, dim, lift }: { raise: boolean; laid: Laid[]; f: ReturnType<typeof frame>; sel: number[]; allow: Set<number> | null; lv: number; deal: number; pile: { x: number; y: number }; dim: boolean; lift: number }) {
  const els = useRef(new Map<number, HTMLElement>()), was = useRef(new Map<number, Laid>()), dealt = useRef(-1), [ghosts, setGhosts] = useState<Laid[]>([]);
  useLayoutEffect(() => {
    const now = new Map(laid.map(c => [c.id, c])), fresh = laid.filter(c => !was.current.has(c.id)), gone = [...was.current.values()].filter(c => !now.has(c.id) && c.zone === "table"), dealing = dealt.current !== deal && fresh.filter(c => c.zone === "hand").length > 20; dealt.current = deal; was.current = now; if (calm()) return;
    const hands = laid.filter(c => c.zone === "hand"); fresh.forEach(c => { const el = els.current.get(c.id); if (!el) return; const end = put(c, f.cw, f.ch);
      if (c.zone === "hand") { const i = hands.indexOf(c); if (dealing) { el.animate([{ transform: put({ x: f.w / 2, y: f.h * .3, s: .5, r: -12 + i }, f.cw, f.ch), opacity: 0 }, { opacity: 1, offset: .2 }, { transform: end, opacity: 1 }], { duration: 420, delay: i * 42, easing: "cubic-bezier(.2,.8,.3,1)", fill: "backwards" }); const inner = el.firstElementChild as HTMLElement | null; inner?.animate([{ transform: "rotateY(90deg)" }, { transform: "none" }], { duration: 240, delay: i * 42 + 170, fill: "backwards" }); } else el.animate([{ transform: put({ x: c.x, y: c.y - f.ch * .9 }, f.cw, f.ch), opacity: 0 }, { transform: end, opacity: 1 }], { duration: 460, delay: 620, easing: "cubic-bezier(.2,.9,.3,1.1)", fill: "backwards" }); return; }
      const g = c.from ?? { x: f.w / 2, y: f.hand.y, s: .8 }, k = laid.filter(x => x.zone === "table" && x.z >= c.z - 13 && x.z < c.z && x.y === c.y).length; el.animate([{ transform: put({ ...g, r: -16 }, f.cw, f.ch), opacity: .2 }, { transform: put({ x: c.x, y: c.y - 16, s: c.s * 1.22, r: 2 }, f.cw, f.ch), opacity: 1, offset: .68 }, { transform: end }], { duration: 270, delay: k * 22, easing: "cubic-bezier(.3,.7,.3,1)", fill: "backwards" }); });
    if (gone.length) { setGhosts(gone); const t = setTimeout(() => setGhosts([]), 300); return () => clearTimeout(t); }
  }, [laid]);
  const live = new Set(laid.map(c => c.id));
  return <div className="gd-cards">{ghosts.filter(c => !live.has(c.id)).map(c => <span key={"g" + c.id} className="gd-c gd-ghost" style={{ transform: put({ ...c, s: c.s }, f.cw, f.ch), zIndex: c.z, "--gone": put({ x: c.x + (pile.x - c.x) * .3, y: c.y - f.h * .12, s: c.s * .7, r: 6 }, f.cw, f.ch) } as CSSProperties}><Face kind={c.id % 54} as={c.face} lv={lv}/></span>)}
    {[...laid].sort((a, b) => a.id - b.id).map(c => { const on = c.zone === "hand" && sel.includes(c.id), off = c.zone === "hand" && allow && !allow.has(c.id); return <span key={c.id} ref={el => { if (el) els.current.set(c.id, el); else els.current.delete(c.id); }} className="gd-c" data-zone={c.zone} data-hand={c.zone === "hand" ? c.id : undefined} data-on={on || undefined} data-no={off || undefined} data-dim={dim && c.zone === "hand" || undefined} aria-label={c.zone === "hand" ? nameOf(c.id % 54) : undefined} style={{ transform: put(c, f.cw, f.ch, on ? c.over?.some(x => !sel.includes(x)) ? Math.min(lift, (c.step ?? 0) * .4) : lift : 0), zIndex: c.z + (raise && on ? 500 : 0), "--ix": c.ix ? c.ix.toFixed(1) + "px" : undefined } as CSSProperties}><Face kind={c.id % 54} as={c.face} lv={lv}/></span>; })}</div>;
}
/** 进贡和还牌：在桌子中间亮一下，再飞过去 */
function Flight({ card, from, to, mid, f, lv }: { card: number | null; from: { x: number; y: number }; to: { x: number; y: number }; mid: { x: number; y: number }; f: ReturnType<typeof frame>; lv: number }) {
  const ref = useRef<HTMLSpanElement>(null), s = f.tw / f.cw;
  useLayoutEffect(() => { const m = { x: (from.x + to.x + mid.x * 2) / 4, y: (from.y + to.y + mid.y * 2) / 4 }; ref.current?.animate([{ transform: put({ ...from, s: .2, r: -20 }, f.cw, f.ch), opacity: 0 }, { transform: put({ ...m, s: s * 1.5 }, f.cw, f.ch), opacity: 1, offset: .32 }, { transform: put({ ...m, s: s * 1.5, r: 1 }, f.cw, f.ch), opacity: 1, offset: .68 }, { transform: put({ ...to, s: .2, r: 16 }, f.cw, f.ch), opacity: 0 }], { duration: 1240, easing: "cubic-bezier(.4,.1,.3,1)", fill: "both" }); }, []);
  return <span className="gd-c gd-fly" ref={ref} style={{ zIndex: 900 }}>{card === null ? <Back/> : <Face kind={card % 54} lv={lv}/>}</span>;
}
export { beats };
