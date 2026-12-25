import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as PE, type ReactNode } from "react";
import { CHALLENGES, LEVELS, ROUNDS, SPECIALISTS, starsFor, TOOLS, type SpecialistId } from "../../../../packages/the-gang/src/data.ts";
import { stacksOf, whyNotPlan, type Move, type View } from "../../../../packages/the-gang/src/engine.ts";
import { best, CATS, catOf, core, five, isJoker, JACK, rankText, SUIT_NAMES, type Card as C } from "../../../../packages/the-gang/src/poker.ts";
import { PHRASES, type TgAction, type TgSnapshot } from "../../../../packages/the-gang/src/protocol.ts";
import { Card, Chip, Dot, Exit, Face, Hand, hue, Mini, Pic, Pip, word } from "./bits.tsx";
import { Finale, loadVault } from "./Finale.tsx";
import { useFly } from "./fly.ts";
import { calm, Sheet, useSeconds } from "./parts.tsx";
import { Ranks } from "./Rules.tsx";
import { cue } from "./sfx.ts";
import { join, note, short, tagOf, whyLost } from "./words.ts";

export type Go = (a: TgAction) => Promise<boolean>;
type Sel = { k: "chip" | "exit"; id: number; from: number | null };
type Dock = { say: ReactNode; label: string; on?: () => void; tone?: "hot" | "gold"; more?: ReactNode; second?: { label: string; on: () => void } };
const RANKS = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];

export function Table({ snap, me, go, busy, host, party }: { snap: TgSnapshot; me: number; go: Go; busy: boolean; host: boolean; party: boolean }) {
  const v = snap.view!, root = useRef<HTMLDivElement>(null), r = v.round, own = me >= 0, hand = v.hand ?? [], name = (i: number) => i === me ? "你" : short(snap.players[i]?.name ?? ""), names = (x: number[]) => join(x.map(name));
  const [sel, setSel] = useState<Sel | null>(null), [cards, setCards] = useState<C[]>([]), [num, setNum] = useState<number | null>(null), [sheet, setSheet] = useState<"ranks" | "log" | "talk" | "tool" | `h${number}` | `s${number}` | "phone" | null>(null);
  const seconds = useSeconds(snap.wait?.seconds, `${snap.match}:${v.heist}:${v.step}:${r}:${v.shown}:${snap.wait?.total}:${!!v.plan}`);
  const skip = useRef(""); useFly(root, v, me, skip);
  const list = v.chips[r] ?? [], held = list.find(c => c.hold === me), exit = v.exits.find(c => c.hold === me), show = ["last", "tool", "guess", "show", "over", "end"].includes(v.step), over = v.step === "over" || v.step === "end", picking = v.step === "chips" && !v.plan && !v.task;

  // 换了一步，手上选着的东西就放下
  const rowsRef = useRef<HTMLOListElement>(null), [tight, setTight] = useState(false); useEffect(() => { const e = rowsRef.current; if (!e || typeof ResizeObserver === "undefined") return; const o = new ResizeObserver(() => setTight((e.firstElementChild?.clientHeight ?? 99) < 48)); o.observe(e); return () => o.disconnect(); }, [show, v.n]);
  const phase = [snap.match, v.heist, r, v.step, v.shown, !!v.plan, v.task?.id, v.ask, v.dealer].join(":");
  useEffect(() => { setSel(null); setCards([]); setNum(null); }, [phase]);
  useEffect(() => { if (sel && (sel.k === "chip" ? list : v.exits)[sel.id]?.hold !== sel.from) { setSel(null); cue("bad"); } }, [v.seq]);
  useEffect(() => { const t = setTimeout(() => void loadVault().catch(() => {}), 2500); return () => clearTimeout(t); }, []);

  // ── 声音跟着局面走 ──
  const was = useRef({ heist: v.heist, round: r, shown: v.shown, chat: snap.chat.at(-1)?.id ?? 0, news: v.news.length, mine: 0 });
  useEffect(() => {
    const w = was.current, chat = snap.chat.at(-1), mine = v.waiting.includes(me) ? 1 : 0;
    if (v.heist !== w.heist) { cue("shuffle"); hand.forEach((_, i) => cue("deal", 500 + i * 130)); }
    else if (r !== w.round && !show) { cue("lock"); if (v.opts.flow !== "vote") for (let i = 0; i < (r === 2 ? 3 : 1); i++) cue("flip", 520 + i * 150); }
    if (v.shown > w.shown && v.step !== "end") { const i = v.order[v.shown - 1]; cue("flip"); cue(v.wrong.includes(i) ? "wrong" : v.shown === v.order.length ? "top" : "right", 420); }
    if (chat && chat.id > w.chat && chat.seat !== me) cue("say");
    if (mine && !w.mine && !["chips", "over"].includes(v.step)) cue("turn");
    was.current = { heist: v.heist, round: r, shown: v.shown, chat: chat?.id ?? 0, news: v.news.length, mine };
  }, [snap.version]);
  const hurry = own && v.waiting.includes(me) && !!snap.wait && seconds <= 10 && seconds > 0; useEffect(() => { if (hurry) cue("tick"); }, [hurry, seconds]);

  // ── 开场、消息、结局 ──
  const [intro, setIntro] = useState(v.step !== "end" && !over && r <= 1 && v.shown === 0 && !v.chips.flat().some(c => c.hold !== null));
  const heistSeen = useRef(v.heist * 1000 + snap.match); useEffect(() => { const k = v.heist * 1000 + snap.match; if (k !== heistSeen.current) { heistSeen.current = k; setIntro(true); } }, [v.heist, snap.match]);
  useEffect(() => { if (!intro) return; const t = setTimeout(() => setIntro(false), calm() ? 900 : v.challenges.length || v.specialist ? 2600 : 1700); return () => clearTimeout(t); }, [intro, v.heist]);
  const newsAt = useRef({ heist: v.heist, n: v.news.length }), [toast, setToast] = useState<{ id: number; x: NonNullable<ReturnType<typeof note>> }[]>([]), toastId = useRef(0);
  useEffect(() => {
    const at = newsAt.current, from = at.heist === v.heist ? at.n : 0, fresh = v.step === "end" ? [] : v.news.slice(from); newsAt.current = { heist: v.heist, n: v.news.length };
    const add = fresh.map(x => note(x, name, me)).filter(x => x !== null).map(x => ({ id: ++toastId.current, x })); if (add.length) { setToast(t => [...t, ...add].slice(-4)); cue("news"); }
  }, [v.news.length, v.heist]);
  useEffect(() => { if (!toast.length || intro) return; const t = setTimeout(() => setToast(x => x.slice(1)), toast.length > 1 ? 1700 : 3200); return () => clearTimeout(t); }, [toast, intro]);
  const endKey = over ? snap.match + ":" + v.heist : "", [final, setFinal] = useState(over && (snap.since ?? 9e9) < 3000), ended = useRef(endKey);
  useEffect(() => { if (endKey && ended.current !== endKey) { setFinal(true); setSheet(null); setToast([]); } ended.current = endKey; }, [endKey]);
  const [talk, setTalk] = useState<Record<number, { id: number; n: number }>>({}), said = useRef(snap.chat.at(-1)?.id ?? 0);
  useEffect(() => { for (const l of snap.chat) if (l.id > said.current) { said.current = l.id; setTalk(t => ({ ...t, [l.seat]: l })); setTimeout(() => setTalk(t => { if (t[l.seat]?.id !== l.id) return t; const { [l.seat]: _, ...rest } = t; return rest; }), 3200); } }, [snap.chat]);

  // ── 牌型 ──
  const omaha = v.opts.flow === "omaha", mine = useMemo(() => { if (!hand.length || hand.some(isJoker)) return null; const b = best(hand, stacksOf(v, me), omaha); return { key: b.key, core: new Set(core(five(b.from, b.key), b.key)) }; }, [v.seq, v.heist, me]);
  const nowSeat = show && v.shown > 0 ? v.order[v.shown - 1] : null, [look, setLook] = useState<number | null>(null); useEffect(() => setLook(null), [v.shown, v.heist, v.step]);
  const watch = look ?? nowSeat, [lit, used] = useMemo((): [Set<C> | null, Set<C> | null] => { if (!show) return [mine?.core ?? null, null]; const h = watch === null ? null : v.hands[watch], k = watch === null ? null : v.keys[watch]; if (!h || k == null) return [null, null]; const b = best(h, stacksOf(v, watch!), omaha), f = five(b.from, b.key); return [new Set(core(f, b.key)), new Set(f)]; }, [v.seq, watch, show, mine]);
  
  // ── 操作 ──
  const act = async (m: Move) => { const ok = await go(m); if (ok) { setSel(null); setCards([]); setNum(null); } return ok; };
  const pickChip = (id: number, from: number | null) => { if (!own || !picking || busy) return; const c = list[id]; if (c.dark && from !== null) { cue("bad"); setToast(t => [...t, { id: ++toastId.current, x: { icon: "h2", title: "暗面筹码", text: "第一次被拿走以后就锁住了，不能再换" } }].slice(-3)); return; } if (held?.dark && from !== me) { cue("bad"); return; } cue("tap"); setSel(s => s?.k === "chip" && s.id === id ? null : { k: "chip", id, from }); };
  const pickExit = (id: number, from: number | null) => { if (!own || !picking || busy || r !== 4) return; cue("tap"); setSel(s => s?.k === "exit" && s.id === id ? null : { k: "exit", id, from }); };
  const pickCard = (c: C, most = 1) => { cue("tap"); setCards(x => x.includes(c) ? x.filter(y => y !== c) : most === 1 ? [c] : [...x, c].slice(-most)); };
  const freeChips = list.filter(c => c.hold === null).length, freeExits = r === 4 ? v.exits.filter(c => c.hold === null).length : 0;
  const closes = (s: Sel) => s.from === null && (s.k === "chip" ? !held && freeChips === 1 && !freeExits : !exit && freeExits === 1 && !freeChips);
  const nextText = r === 4 ? "开始亮牌" : v.challenges.includes(5) && r === 2 ? "直接翻最后一张" : "翻下一张牌";
  const takeSel = (s: Sel) => s.from === me ? act(s.k === "chip" ? { type: "BACK", round: r } : { type: "STAY" }) : act(s.k === "chip" ? { type: "TAKE", round: r, id: s.id, from: s.from } : { type: "EXIT", id: s.id, from: s.from });

  // 按住筹码拖到自己面前，松手就拿到
  const drag = useRef<{ s: Sel; x: number; y: number; el: HTMLElement | null; src: HTMLElement } | null>(null), [over2, setOver2] = useState(false), dragged = useRef(0);
  const down = (e: PE<HTMLElement>, s: Sel) => { if (!own || !picking || busy || s.from === me || held?.dark || s.k === "chip" && list[s.id].dark && s.from !== null) return; drag.current = { s, x: e.clientX, y: e.clientY, el: null, src: e.currentTarget }; };
  useEffect(() => {
    const hit = (e: PointerEvent) => { const b = root.current?.querySelector(".tg-mine")?.getBoundingClientRect(); return !!b && e.clientX > b.left && e.clientX < b.right && e.clientY > b.top - 12; };
    const move = (e: PointerEvent) => {
      const d = drag.current; if (!d) return; const base = root.current!.getBoundingClientRect();
      if (!d.el) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 9) return; const chip = d.src.querySelector(".tg-chip, .tg-exit"); if (!chip) { drag.current = null; return; } d.el = document.createElement("div"); d.el.className = "tg-fly drag"; d.el.append(chip.cloneNode(true)); d.el.style.setProperty("--c", "58px"); root.current!.querySelector(".tg-air")!.append(d.el); (chip as HTMLElement).style.opacity = ".25"; setSel(d.s); cue("tap"); }
      d.el.style.transform = `translate(${e.clientX - base.left - 29}px, ${e.clientY - base.top - 44}px)`; setOver2(hit(e));
    };
    const up = (e: PointerEvent) => {
      const d = drag.current; drag.current = null; if (!d?.el) return; dragged.current = Date.now(); const chip = d.src.querySelector<HTMLElement>(".tg-chip, .tg-exit"); if (chip) chip.style.opacity = ""; d.el.remove(); setOver2(false);
      if (e.type === "pointerup" && hit(e)) { skip.current = `${d.s.k === "chip" ? r : 0}-${d.s.id}`; void takeSel(d.s).then(ok => { if (!ok) skip.current = ""; }); } else setSel(null);
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up); return () => { removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); };
  });
  const tap = (f: () => void) => () => { if (Date.now() - dragged.current > 80) f(); };

  // ── 底下那一条：现在要做什么 ──
  const wait = v.waiting.filter(i => i !== me), late = snap.wait?.offline, waiting = (what: string) => late != null ? `${name(late)}掉线了，等一会儿由电脑代打` : wait.length ? `等${names(wait)}${what}` : "稍等";
  const dock = ((): Dock => {
    if (v.plan) {
      const p = v.plan, who = <>{name(p.by)}想请<b>{SPECIALISTS[p.id].name}</b>：{p.id === 1 ? `${name(p.who)}给${name(p.to!)}看一张手牌` : p.id === 2 ? `${name(p.who)}说出现在的牌型` : p.id === 4 ? `问${name(p.who)}有几张 ${rankText(p.v!)}` : p.id === 5 ? `${name(p.who)}多抽一张再扔一张` : p.id === 7 ? `${name(p.who)}多拿一张 J 再扔一张` : `${name(p.who)}压过同牌型的人`}</>;
      return !own || p.ok[me] ? { say: who, label: waiting("答应"), second: own ? { label: "算了", on: () => void act({ type: "REFUSE" }) } : undefined } : { say: who, label: "同意", on: () => void act({ type: "AGREE" }), second: { label: "不同意", on: () => void act({ type: "REFUSE" }) } };
    }
    if (v.step === "joker") return v.joker ? { say: "你抽到了小丑。这两张留一张当手牌", label: cards.length ? "就留这张" : "先点一张", on: cards.length ? () => void act({ type: "JOKER", card: cards[0] }) : undefined, second: v.joker.some(isJoker) ? { label: "重新翻两张", on: () => void act({ type: "JOKER", card: null }) } : undefined, more: <span className="tg-row big">{v.joker.map(c => <button type="button" key={c} disabled={isJoker(c)} aria-pressed={cards.includes(c)} onClick={() => pickCard(c)}><Card c={c}/></button>)}</span> } : { say: "有人抽到小丑，正在换牌", label: waiting("换牌") };
    if (v.task) {
      const t = v.task; if (t.who !== me) return { say: t.k === "show" ? `${name(t.who)}在挑一张牌给${name(t.to!)}看` : `${name(t.who)}在挑一张牌扔掉`, label: waiting("挑牌") };
      return { say: t.k === "show" ? `挑一张手牌，只给${name(t.to!)}看` : "挑一张手牌扔掉", label: cards.length ? t.k === "show" ? `给${name(t.to!)}看这张` : "扔掉这张" : "先点一张手牌", tone: t.k === "drop" ? "hot" : undefined, on: cards.length ? () => void act({ type: "CARD", card: cards[0] }) : undefined };
    }
    if (!own && !over) return { say: "你在旁观", label: wait.length ? waiting("行动") : "看他们亮牌" };
    switch (v.step) {
      case "pass": return v.pick !== null ? { say: "选好了，等大家一起传", label: waiting("选牌") } : { say: `挑一张手牌，传给左手边的${name((me + 1) % v.n)}`, label: cards.length ? `传给${name((me + 1) % v.n)}` : "先点一张手牌", tone: "hot", on: cards.length ? () => void act({ type: "PICK", v: cards[0] }) : undefined };
      case "mix": return v.done[me] ? { say: "记住你原来的牌，马上全部洗在一起", label: waiting("记牌") } : { say: "先记住自己的手牌。等会儿会全部混在一起重新发", label: "记住了，洗牌", on: () => void act({ type: "READY" }) };
      case "vote": return v.pick !== null ? { say: `你投了第 ${v.pick + 1} 张`, label: waiting("投票") } : { say: "投票换掉一张公共牌，票最多的那张会换掉", label: num === null ? "先点一张公共牌" : `换掉第 ${num + 1} 张`, on: num === null ? undefined : () => void act({ type: "PICK", v: num }) };
      case "deal": {
        const d = v.deal!; if (!d.cards) return { say: `${name(v.dealer!)}是荷官，正在挑公共牌`, label: waiting("挑牌") }; const left = d.need - cards.length;
        return { say: d.own ? `你是荷官。从手牌里挑 ${d.need} 张当公共牌` : `你是荷官。挑 ${d.need} 张当公共牌，剩下的扔掉`, label: left > 0 ? `还要挑 ${left} 张` : "放到桌上", on: left ? undefined : () => void act({ type: "DEAL", cards }), more: d.own ? undefined : <span className="tg-row big">{d.cards.map(c => <button type="button" key={c} aria-pressed={cards.includes(c)} onClick={() => pickCard(c, d.need)}><Card c={c}/></button>)}</span> };
      }
      case "chips": {
        if (sel) {
          const what = sel.k === "exit" ? "撤退筹码" : `${list[sel.id].star} 星`, end = closes(sel);
          if (sel.from === me) return { say: sel.k === "exit" ? "放回去就要照常亮牌" : "放回桌上，等会儿再拿", label: `把${sel.k === "exit" ? "撤退筹码" : ` ${what}`}放回去`, on: () => void takeSel(sel), second: { label: "取消", on: () => setSel(null) } };
          return { say: end ? `这是最后一枚，拿了就不能再换，${nextText}` : sel.from !== null ? `${name(sel.from)}会空着手，要再去拿一枚` : sel.k === "exit" ? "拿了它，这一场你不用亮牌" : held ? `你手里的 ${held.star} 星会放回桌上` : "拿了以后还能换", label: `${sel.from !== null ? `从${name(sel.from)}那里` : ""}拿${sel.k === "exit" ? "撤退筹码" : ` ${what}`}${end ? "，定下来" : ""}`, tone: end ? "hot" : undefined, on: () => void takeSel(sel), second: { label: "取消", on: () => setSel(null) } };
        }
        if (!held) { const s = starsFor(v.n); return { say: r === 1 ? <>觉得自己最弱就拿 {s[0]} 星，最强就拿 {s[s.length - 1]} 星</> : <>公共牌变了，重新想想自己排第几</>, label: `点一枚${ROUNDS[r]}筹码` }; }
        if (!freeChips && freeExits) return { say: exit ? "你这一场不用亮牌" : "牌最没把握的人，可以拿走撤退筹码", label: `还剩 ${freeExits} 枚撤退筹码没人拿` };
        return { say: held.dark ? "暗面筹码拿了就锁住了" : "想换就再点别的筹码", label: waiting("拿筹码") };
      }
      case "last": return !v.waiting.includes(me) ? { say: "马上亮牌", label: waiting("决定") } : { say: "亮牌以前，还能用专家或者工具", label: "不用了，亮牌", on: () => void act({ type: "KEEP" }), second: v.tool && !v.spent[me] && ["night", "bar", "jam"].includes(v.tool) ? { label: TOOLS[v.tool].name, on: () => setSheet("tool") } : v.specialist && !v.used ? { label: SPECIALISTS[v.specialist].name, on: () => setSheet(`s${v.specialist!}`) } : v.phone?.two ? { label: "打电话", on: () => setSheet("phone") } : undefined };
      case "tool": {
        if (!v.waiting.includes(me)) return { say: `${name(v.waiting[0])}可以用工具改牌`, label: waiting("决定") }; const t = v.tool!, ok = cards.length > 0 && num !== null;
        return { say: t === "smoke" ? "点一张或两张手牌，再选花色" : "点一张手牌，再选加 1 还是减 1", label: ok ? `用${TOOLS[t].name}` : TOOLS[t].name, on: ok ? () => void act(t === "smoke" ? { type: "TOOL", id: t, cards, suit: num! } : { type: "TOOL", id: t, cards, d: num as 1 | -1 }) : undefined, second: { label: "不用，亮牌", on: () => void act({ type: "KEEP" }) },
          more: <span className="tg-opts">{t === "smoke" ? [0, 1, 2, 3].map(s => <button type="button" key={s} aria-pressed={num === s} aria-label={SUIT_NAMES[s]} onClick={() => { cue("tap"); setNum(s); }}><Pip s={s}/></button>) : ([1, -1] as const).map(d => <button type="button" key={d} aria-pressed={num === d} onClick={() => { cue("tap"); setNum(d); }}>{d > 0 ? "加 1" : "减 1"}</button>)}</span> };
      }
      case "guess": {
        const top = v.top!, what = v.ask === "rank" ? "手里有哪个点数" : "最后是什么牌型"; if (top === me) return { say: `大家在猜你${what}，你别出声`, label: waiting("猜") }; const mineVote = v.votes[me], pick = num ?? mineVote;
        const opts = v.ask === "rank" ? RANKS : [10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
        return { say: <>一起猜：{name(top)}{what}。要猜成一样的才算</>, label: pick === null ? "先点一个" : pick === mineVote ? `你猜${v.ask === "rank" ? " " + rankText(pick) : CATS[pick]}，等大家一致` : `就猜${v.ask === "rank" ? " " + rankText(pick) : CATS[pick]}`, on: pick !== null && pick !== mineVote ? () => void act({ type: "PICK", v: pick }) : undefined,
          more: <span className="tg-opts" data-many={v.ask}>{opts.map(x => <button type="button" key={x} aria-pressed={pick === x} onClick={() => { cue("tap"); setNum(x); }}>{v.ask === "rank" ? rankText(x) : CATS[x]}<u>{v.votes.map((p, i) => p === x ? <i key={i} style={hue(i)}/> : null)}</u></button>)}</span> };
      }
      case "show": return { say: v.shown < v.order.length ? <>从星少的开始亮牌，后面的不能更小</> : <>都亮完了</>, label: v.shown < v.order.length ? `下一个：${name(v.order[v.shown])}` : "看看结果" };
      case "over": { const n = v.done.filter(Boolean).length; return !own ? { say: "看完就开下一场", label: "你在旁观" } : v.done[me] ? { say: `${n} 个人准备好了`, label: waiting("看完") } : { say: nextUp(v), label: "下一场", on: () => void act({ type: "READY" }), tone: "gold" }; }
      case "end": return party ? { say: "这一局打完了", label: "回到派对看积分" } : host ? { say: `${v.wins} 座金库，${v.alarms} 次警报`, label: "再来一局", tone: "gold", on: () => void go({ type: "START" }), second: { label: "改设置", on: () => void go({ type: "LOBBY" }) } } : { say: `${v.wins} 座金库，${v.alarms} 次警报`, label: "等房主再开一局" };
    }
  })();

  const handPick = own && (v.task?.who === me || v.step === "pass" && v.pick === null || v.step === "tool" && v.waiting.includes(me) || v.deal?.own && !!v.deal.cards), most = v.step === "tool" ? v.tool === "smoke" ? 2 : 1 : v.deal?.own ? v.deal.need : 1;
  const others = Array.from({ length: v.n }, (_, i) => own ? (me + 1 + i) % v.n : i).filter(i => i !== me), flow = v.opts.flow, base = v.opts.vaults ? 5 : 3;
  const past = (i: number) => [1, 2, 3, 4].filter(x => (x < r || show) && !(x === 1 && v.challenges.includes(1)) && !(x === 3 && v.challenges.includes(5)) && x <= r && (x !== r || show)).map(x => <Dot key={x} r={x} star={v.dark.includes(x) ? null : v.chips[x].find(c => c.hold === i)?.star ?? null}/>);
  const said3 = (i: number) => { const f = v.news.find(x => x.k === "faces"), s = v.news.find(x => x.k === "sums"), cat = v.news.filter(x => x.k === "cat" && x.seat === i).at(-1); return <>{f?.k === "faces" && <em className="tg-fact">{f.list[i]} 张人头</em>}{s?.k === "sums" && <em className="tg-fact">和 {s.list[i]}</em>}{cat?.k === "cat" && <em className="tg-fact">{ROUNDS[cat.round]}轮{CATS[cat.cat]}</em>}{v.muscle === i && <em className="tg-fact hot">打手</em>}</>; };
  const known = (i: number) => [...v.night.filter(x => x.seat === i).map(x => x.card), ...v.peeks.filter(x => x.from === i).map(x => x.card)];
  const board = (cs: C[][], at = 0, tapAt?: (i: number) => void) => cs.map((s, i) => { const wrap = <span className="tg-stack" data-n={s.length > 1 ? s.length : undefined}>{s.map((c, j) => <Card key={c} c={c} flip wait={i >= at ? 480 + (i - at) * 150 : 0} lit={!!lit?.has(c)} dim={show && !!used && !used.has(c)}/>)}</span>; return tapAt ? <button type="button" key={i} aria-pressed={num === i} onClick={() => tapAt(i)}>{wrap}</button> : <span key={i}>{wrap}</span>; });
  const fresh = r === 2 ? 0 : r === 3 ? 3 : r === 4 ? 4 : 0, empty = (n: number) => Array.from({ length: Math.max(0, n) }, (_, i) => <span key={"e" + i} className="tg-hole"/>);

  const pool = (row: "chip" | "exit") => (row === "chip" ? list : v.exits).map((c, id) => { const on = sel?.k === row && sel.id === id, s: Sel = { k: row, id, from: c.hold }; return <li key={id}><button type="button" className="tg-spot" data-on={on || undefined} data-held={c.hold !== null || undefined} data-lock={c.dark && c.hold !== null || undefined} data-spot={`pool-${row === "chip" ? r : 0}-${id}`} data-testid={`tg-${row}-${id}`} disabled={!own || !picking}
    aria-label={`${row === "chip" ? `${ROUNDS[r]}色 ${c.star} 星` : "撤退筹码"}${c.hold === null ? "，还没人拿" : `，在${name(c.hold)}手里`}`} aria-pressed={on} onPointerDown={e => { if (c.hold === null) down(e, s); }} onClick={tap(() => row === "chip" ? pickChip(id, c.hold) : pickExit(id, c.hold))}>{c.hold === null ? row === "chip" ? <Chip r={r} star={c.star} dark={c.dark}/> : <Exit/> : <><b>{row === "chip" ? c.star : "撤"}</b><Face i={c.hold}/></>}</button></li>; });

  const rows = show ? [...v.order, ...Array.from({ length: v.n }, (_, i) => i).filter(i => !v.order.includes(i)).sort((a, b) => a - b)] : [];
  const res = v.result, many = v.challenges.length + +!!v.specialist + +!!(v.tool && !v.spent[me]) > 2;
  return <div className="tg-table" ref={root} data-show={show || undefined} data-n={v.n} data-flow={flow} data-step={v.step} data-round={r} data-tags={v.challenges.length || v.specialist || v.tool ? true : undefined}>
    <div className="tg-bar"><span className="tg-gold" role="img" aria-label={`开了 ${v.wins} 座金库，要 ${v.need} 座`}>{Array.from({ length: base }, (_, i) => <i key={i} data-on={i < v.wins || undefined} data-lock={v.vaults[i] || undefined}><Pic n="bar"/></i>)}</span><b className="tg-no">第 {v.heist} 场</b><span className="tg-alarms" role="img" aria-label={`响了 ${v.alarms} 次警报，${v.max} 次就输`}>{Array.from({ length: v.max }, (_, i) => <i key={i} data-on={i < v.alarms || undefined}><Pic n="bell"/></i>)}</span></div>
    {(v.challenges.length > 0 || v.specialist || v.tool || v.locks.yellow || v.locks.orange) && <div className="tg-tags">{v.challenges.map(x => <button type="button" key={"h" + x} className="bad" onClick={() => { cue("sheet"); setSheet(`h${x}`); }}><Pic n={"h" + x}/>{many ? CHALLENGES[x].name : CHALLENGES[x].tag}</button>)}{v.specialist && <button type="button" data-off={v.used || undefined} data-live={!v.used && own && ["chips", "last"].includes(v.step) || undefined} onClick={() => { cue("sheet"); setSheet(`s${v.specialist!}`); }}><Pic n={"s" + v.specialist}/>{SPECIALISTS[v.specialist].name}{many ? "" : v.used ? "，用过了" : "能帮忙"}</button>}{v.tool && !v.spent[me] && <button type="button" data-live={["chips", "last"].includes(v.step) && !["smoke", "pick"].includes(v.tool) || undefined} onClick={() => { cue("sheet"); setSheet(v.tool === "phone" ? "phone" : "tool"); }}><Pic n={"t-" + v.tool}/>{many ? "" : "你的"}{TOOLS[v.tool].name}</button>}</div>}

    {!show && <ul className="tg-crew" data-many={others.length > 5 || undefined}>{others.map(i => { const p = snap.players[i], c = list.find(x => x.hold === i), x = v.exits.findIndex(e => e.hold === i), id = c ? list.indexOf(c) : -1, k = known(i), minis = flow === "stud" ? v.open[i].flat() : flow === "banana" ? stacksOf(v, i).flat() : null;
      return <li key={i} style={hue(i)} data-wait={v.waiting.includes(i) || undefined} data-off={!p?.online && !p?.bot || undefined} data-sel={sel?.from === i || undefined}><button type="button" data-testid={"tg-seat-" + i} disabled={!own || !picking || !c} aria-label={`${name(i)}${c ? `，拿着${ROUNDS[r]}色 ${c.star} 星` : "，还没拿筹码"}`} onPointerDown={e => { if (c) down(e, { k: "chip", id, from: i }); }} onClick={tap(() => pickChip(id, i))}>
        <Face i={i}/><span className="tg-who"><b>{name(i)}</b><span className="tg-past">{past(i)}</span></span><span className="tg-now" data-spot={"seat-" + i}>{c && <Chip key={r} r={r} star={c.star} dark={c.dark}/>}</span></button>
        {x >= 0 && <button type="button" className="tg-out" data-spot={`seat-${i}-x`} disabled={!own || !picking} onClick={() => pickExit(x, i)}><Exit/></button>}{k.length > 0 && <span className="tg-know">{k.map(c2 => <Mini key={c2} c={c2}/>)}</span>}{minis && <span className="tg-minis" data-n={minis.length}>{minis.map(c2 => <Mini key={c2} c={c2}/>)}</span>}<span className="tg-facts">{v.dealer === i && <em className="tg-fact gold">荷官</em>}{p?.auto && <em className="tg-fact">代打</em>}{said3(i)}</span>{talk[i] && <span className="tg-talk" key={talk[i].id}>{PHRASES[talk[i].n]}</span>}</li>; })}</ul>}

    <div className="tg-vault"><div className="tg-door" aria-hidden="true"><Pic n="door"/><Pic n="dial" className="tg-dial" style={{ transform: `rotate(${(v.heist * 4 + r) * -72 - (show ? 72 : 0)}deg)` }}/></div><div className="tg-face-plate">
      {!show && <ol className="tg-locks" aria-label={`第 ${r} 轮`}>{[1, 2, 3, 4].map(x => { const no = x === 1 && v.challenges.includes(1) || x === 3 && v.challenges.includes(5); return <li key={x} data-r={x} data-s={no ? "no" : x < r ? "done" : x === r ? "now" : "next"}>{x === r ? `${ROUNDS[x]}筹码` : ROUNDS[x]}</li>; })}</ol>}
      <div className="tg-board" data-n={v.board.length}>{flow === "stud" ? show ? null : <>{own && board(v.open[me], v.open[me].length - 1)}{empty(own ? 4 - v.open[me].length : 0)}<small>你面前的明牌，只有你能用</small></> : flow === "banana" ? show ? null : own && <><span className="tg-side">{board(v.edge[(me + v.n - 1) % v.n], r === 2 ? 0 : v.edge[(me + v.n - 1) % v.n].length - 1)}{empty(3 - v.edge[me].length)}</span><span className="tg-side">{board(v.edge[me], r === 2 ? 0 : v.edge[me].length - 1)}{empty(3 - v.edge[me].length)}</span><small>左边和{name((me + v.n - 1) % v.n)}共用，右边和{name((me + 1) % v.n)}共用</small></> : <>{board(v.board, fresh, v.step === "vote" && own && v.pick === null ? i => { cue("tap"); setNum(i); } : undefined)}{empty(5 - v.board.length)}</>}</div>
      {!show && v.step === "chips" && <div className="tg-pool" data-n={v.n}><small>弱</small><ul>{pool("chip")}</ul><small>强</small>{r === 4 && v.exits.length > 0 && <ul className="tg-exits">{pool("exit")}</ul>}</div>}
      {!show && v.step !== "chips" && <div className="tg-step">{dock.more}</div>}
    </div></div>

    {show && <><div className="tg-verdict" data-on={over && !final || undefined} data-win={res?.win || undefined}>{over && !final && res && <><Pic n={res.win ? "bar" : "bell"}/><span><b>{v.step === "end" ? v.wins >= v.need ? "全部得手，大功告成！" : "警报响够了，全员被抓" : res.win ? res.bars > 1 ? "得手！一次开了两座金库" : "得手！金库开了" : res.alarm ? "失手了，警报响了" : "失手了，干扰器压住了警报"}</b><small>{res.win ? res.vaults.includes(1) ? "开到黄锁：下一场黄筹码全是暗的" : res.vaults.includes(2) ? "开到橙锁：下一场橙筹码全是暗的" : "从弱到强，一个都没排错" : whyLost(v, name)}</small></span></>}</div>
      <ol className="tg-rows" ref={rowsRef} data-tight={tight || undefined} style={{ "--rows": rows.length, "--half": Math.ceil(rows.length / 2) } as CSSProperties}>{rows.map(i => { const at = v.order.indexOf(i), out = at < 0, open = v.hands[i] && v.keys[i] !== null, c = v.chips[4].find(x => x.hold === i), bad = v.wrong.includes(i), focus = watch === i, own2 = v.alter[i];
        return <li key={i} style={hue(i)} data-open={open || undefined} data-bad={bad || undefined} data-ok={open && !bad && !out || undefined} data-focus={focus || undefined} data-out={out || undefined} data-next={!out && at === v.shown && !over || undefined}><button type="button" disabled={!open} onClick={() => { cue("tap"); setLook(x => x === i ? null : i); }}>
          <span className="tg-row-chip">{out ? <Exit/> : c && <Chip r={4} star={c.star}/>}</span><Face i={i}/><span className="tg-who"><b>{name(i)}{v.muscle === i && <em>打手</em>}</b><span className="tg-past">{past(i).slice(0, -1)}</span></span>
          <span className="tg-row-cards">{(open || i === me ? v.hands[i]! : Array.from({ length: v.counts[i] }, () => null)).map((x, j) => <Card key={open ? "o" + j : "b" + j} c={open || i === me ? x : null} flip={!!open && i !== me} wait={j * 110} lit={focus && x !== null && !!lit?.has(x)} dim={focus && x !== null && !!used && !used.has(x)}/>)}{own2 && open && <em className="tg-fact gold">改过</em>}</span>
          {flow === "stud" || flow === "banana" ? <span className="tg-minis">{stacksOf(v, i).flat().map(x => <Mini key={x} c={x} lit={focus && lit?.has(x)}/>)}</span> : null}<span className="tg-row-name">{open ? <Hand k={v.keys[i]!}/> : out ? <small>不亮牌</small> : <small>还没亮</small>}</span><span className="tg-mark" aria-label={!open || out ? "" : bad ? "排错了" : "对"}>{open && !out && <svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength={1} d={bad ? "M5 5 19 19M19 5 5 19" : "M4 13 10 19 20.500 6"}/></svg>}</span></button>
          {talk[i] && <span className="tg-talk" key={talk[i].id}>{PHRASES[talk[i].n]}</span>}</li>; })}</ol></>}

    {!show && own && <div className="tg-mine" data-drop={over2 || undefined} data-wait={v.waiting.includes(me) || undefined} data-fan={v.step === "deal" && !!v.deal?.own && !!v.deal.cards || undefined} style={hue(me)}>
      <div className="tg-my-chip"><Face i={me}/><button type="button" className="tg-slot" data-spot={"seat-" + me} data-testid="tg-mine" data-on={sel?.from === me && sel.k === "chip" || undefined} disabled={!held || !picking || held.dark} aria-label={held ? `你拿着${ROUNDS[r]}色 ${held.star} 星，点一下可以放回去` : "你还没拿筹码"} onClick={() => held && pickChip(list.indexOf(held), me)}>{held ? <Chip key={r} r={r} star={held.star} dark={held.dark}/> : null}</button>{exit ? <button type="button" className="tg-out" data-spot={`seat-${me}-x`} disabled={!picking} onClick={() => pickExit(v.exits.indexOf(exit), me)}><Exit/></button> : <span className="tg-past">{past(me)}</span>}{talk[me] && <span className="tg-talk" key={talk[me].id}>{PHRASES[talk[me].n]}</span>}</div>
      <div className="tg-hand" data-n={hand.length}><span className="tg-label">{v.dealer === me && <em className="tg-fact gold">荷官</em>}{mine && <Hand key={v.heist} k={mine.key}/>}{said3(me)}</span><span className="tg-cards">{hand.map((c, j) => { const on = cards.includes(c), card = <Card key={c} c={c} flip wait={(r <= 1 ? 420 : 0) + j * 130} lit={!!lit?.has(c)}/>; return handPick ? <button type="button" key={c} aria-pressed={on} disabled={c === JACK && v.task?.id === 7} onClick={() => pickCard(c, most)}>{card}</button> : <span key={c}>{card}</span>; })}</span></div>
      <div className="tg-side-tools"><button type="button" onClick={() => { cue("sheet"); setSheet("ranks"); }}>牌型</button><button type="button" onClick={() => { cue("sheet"); setSheet("log"); }}>记录</button><button type="button" onClick={() => { cue("sheet"); setSheet("talk"); }}>说话</button></div></div>}

    <div className="tg-dock">{show && dock.more && <div className="tg-step">{dock.more}</div>}{show && v.step === "tool" && v.waiting.includes(me) && <span className="tg-row big">{hand.map(c => <button type="button" key={c} aria-pressed={cards.includes(c)} disabled={c === JACK} onClick={() => pickCard(c, most)}><Card c={c}/></button>)}</span>}
      <p role="status"><span>{dock.say}</span>{snap.wait && (own && v.waiting.includes(me) || seconds <= 30) && !over && <time data-hot={hurry || undefined}>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</time>}</p>
      <div className="tg-go">{dock.second && <button type="button" className="tg-btn" disabled={busy} onClick={() => { cue("tap"); dock.second!.on(); }}>{dock.second.label}</button>}<button type="button" className="tg-btn main" data-testid="tg-main" data-tone={dock.tone} disabled={!dock.on || busy} onClick={dock.on}>{dock.label}</button></div></div>

    <div className="tg-air" aria-hidden="true"/>
    {toast[0] && !intro && !final && <div className="tg-toast" role="status" key={toast[0].id}><Pic n={toast[0].x.icon}/><span><b>{toast[0].x.title}</b>{toast[0].x.text}</span></div>}
    {intro && <button type="button" className="tg-intro" onClick={() => setIntro(false)}><b>第 {v.heist} 场</b>{v.challenges.map(x => <span key={"h" + x} className="bad"><Pic n={"h" + x}/><span><small>挑战</small><b>{CHALLENGES[x].name}</b>{CHALLENGES[x].tag}</span></span>)}{v.specialist && <span><Pic n={"s" + v.specialist}/><span><small>专家</small><b>{SPECIALISTS[v.specialist].name}</b>{SPECIALISTS[v.specialist].text}</span></span>}{!v.challenges.length && !v.specialist && <small>{v.heist === 1 ? `开 ${v.need} 座金库就赢，响 ${v.max} 次警报就输` : `金库 ${v.wins}/${v.need}　警报 ${v.alarms}/${v.max}`}</small>}</button>}
    {final && res && <Finale key={endKey} kind={res.win ? "win" : res.alarm ? "lose" : "quiet"} big={res.win ? v.step === "end" ? "大功告成" : "得手！" : v.step === "end" ? "全员被抓" : res.alarm ? "警报响了" : "失手了"} sub={res.win ? `金库 ${v.wins}/${v.need}` : res.alarm ? `警报 ${v.alarms}/${v.max}` : "干扰器压住了警报"} done={() => setFinal(false)}/>}

    {sheet === "ranks" && <Sheet title="牌型大小" close={() => setSheet(null)}><Ranks now={mine?.key}/></Sheet>}
    {sheet === "talk" && <Sheet title="说话" close={() => setSheet(null)}><p className="tg-tip">不能说自己手里是什么，这几句都不泄密。</p><div className="tg-phrases">{PHRASES.map((p, n) => <button type="button" key={p} className="tg-btn" disabled={busy} onClick={() => { setSheet(null); cue("say"); void go({ type: "SAY", n }); }}>{p}</button>)}</div></Sheet>}
    {sheet === "log" && <Sheet title="这一场的记录" close={() => setSheet(null)}><table className="tg-log"><thead><tr><th/>{[1, 2, 3, 4].map(x => <th key={x}>{ROUNDS[x]}</th>)}</tr></thead><tbody>{Array.from({ length: v.n }, (_, i) => i).map(i => <tr key={i} data-me={i === me || undefined}><th><Face i={i}/>{name(i)}</th>{[1, 2, 3, 4].map(x => { const c = v.chips[x]?.find(y => y.hold === i); return <td key={x}>{c && !v.dark.includes(x) ? <Dot r={x} star={c.star}/> : v.dark.includes(x) ? "？" : "－"}</td>; })}</tr>)}</tbody></table>
      {v.memo.length > 0 && <><h3>你手里走掉的牌</h3><ul className="tg-lines">{v.memo.map((m, i) => <li key={i}>{m.how === "pass" ? `传给了${name((me + 1) % v.n)}：` : m.how === "mix" ? "洗牌以前是：" : "扔掉了："}{m.cards.map(c => <Mini key={c} c={c}/>)}</li>)}</ul></>}
      {v.peeks.length > 0 && <><h3>你看过的牌</h3><ul className="tg-lines">{v.peeks.map((p, i) => <li key={i}>{name(p.from)}有{word(p.card)}</li>)}</ul></>}
      {v.news.length > 0 && <><h3>发生过的事</h3><ul className="tg-lines">{v.news.map((x, i) => { const t = note(x, name, me); return t && <li key={i}><Pic n={t.icon}/>{t.title}：{t.text}</li>; })}</ul></>}
      <h3>前面几场</h3>{v.history.length ? <ul className="tg-lines">{v.history.map((h, i) => <li key={i}><Pic n={h.win ? "bar" : "bell"}/>第 {i + 1} 场{h.win ? `得手，开了 ${h.bars} 座` : h.alarm ? "失手，响了警报" : "失手，没响警报"}</li>)}</ul> : <p className="tg-tip">这是第一场。</p>}</Sheet>}
    {sheet && /^[hs]\d/.test(sheet) && (() => { const k = sheet[0] as "h" | "s", id = Number(sheet.slice(1)), t = tagOf(k, id); return <Sheet title={t.name} close={() => setSheet(null)}><div className="tg-big"><Pic n={sheet}/><p>{t.text}</p></div>{k === "s" && own && id === v.specialist && !v.used && !("now" in t) && <Ask id={id as SpecialistId} v={v} me={me} name={name} busy={busy} go={async m => { if (await act(m)) setSheet(null); }}/>}</Sheet>; })()}
    {sheet === "tool" && v.tool && <Sheet title={TOOLS[v.tool].name} close={() => setSheet(null)}><div className="tg-big"><Pic n={"t-" + v.tool}/><p>{TOOLS[v.tool].when}。{TOOLS[v.tool].text}</p></div>{["night", "bar", "jam"].includes(v.tool) && !v.spent[me] && ["chips", "last"].includes(v.step) && <>{v.tool === "night" && <span className="tg-row big">{hand.map(c => <button type="button" key={c} aria-pressed={cards.includes(c)} onClick={() => pickCard(c)}><Card c={c}/></button>)}</span>}<button type="button" className="tg-btn main" disabled={busy || v.tool === "night" && !cards.length} onClick={() => void act({ type: "TOOL", id: v.tool!, cards }).then(ok => { if (ok) setSheet(null); })}>{v.tool === "night" ? cards.length ? "把这张翻开给大家看" : "先点一张手牌" : `现在用掉${TOOLS[v.tool].name}`}</button></>}</Sheet>}
    {sheet === "phone" && v.phone?.two && <Sheet title="一次性电话" close={() => setSheet(null)}><p className="tg-tip">只能打给其中一位，打完电话就扔了。</p>{v.phone.two.map(id => <section key={id} className="tg-call"><div className="tg-big"><Pic n={"s" + id}/><p><b>{SPECIALISTS[id].name}</b><br/>{SPECIALISTS[id].text}</p></div>{SPECIALISTS[id].now ? <button type="button" className="tg-btn" disabled={busy} aria-pressed={v.phone!.armed === id} onClick={() => void act({ type: "ARM", id: v.phone!.armed === id ? null : id })}>{v.phone!.armed === id ? "已经约好下一场来，点一下取消" : "约下一场来"}</button> : ["chips", "last"].includes(v.step) ? <Ask id={id} phone v={v} me={me} name={name} busy={busy} go={async m => { if (await act(m)) setSheet(null); }}/> : null}</section>)}</Sheet>}
  </div>;
}

/** 下一场会怎样，看完结果就告诉大家 */
function nextUp(v: View) {
  const lv = v.opts.level, tail = v.bar && v.result?.alarm ? "，撬棍惹祸，再多一张挑战" : ""; if (lv === "basic") return `还差 ${v.need - v.wins} 座金库，还能响 ${v.max - v.alarms - 1} 次警报` + tail;
  if (lv === "master") return `${LEVELS.master.name}难度，下一场换掉一张挑战` + tail; return (v.result?.win ? "得手了，下一场会多一张挑战" : "失手了，下一场会来一位专家") + tail;
}
/** 请专家：挑人、挑点数，然后问大家同不同意 */
function Ask({ id, phone, v, me, name, busy, go }: { id: SpecialistId; phone?: boolean; v: View; me: number; name: (i: number) => string; busy: boolean; go: (m: Move) => void }) {
  const [who, setWho] = useState<number | null>(null), [to, setTo] = useState<number | null>(null), [n, setN] = useState<number | null>(null), seats = Array.from({ length: v.n }, (_, i) => i), m = { type: "PLAN" as const, id, who: who ?? -1, ...(id === 1 ? { to: to ?? -1 } : {}), ...(id === 4 ? { v: n ?? -1 } : {}), ...(phone ? { phone: true } : {}) }, why = v.plan ? "先决定上一个提议" : v.task ? "等专家的事办完" : whyNotPlan(v, m);
  const seat = (on: number | null, set: (i: number) => void, not?: number | null) => <div className="tg-pick">{seats.map(i => <button type="button" key={i} aria-pressed={on === i} disabled={i === not} onClick={() => { cue("tap"); set(i); }}><Face i={i}/>{name(i)}</button>)}</div>;
  return <div className="tg-ask"><h3>{id === 1 ? "谁拿牌给人看" : "请谁来做"}</h3>{seat(who, setWho)}{id === 1 && <><h3>给谁看</h3>{seat(to, setTo, who)}</>}{id === 4 && <><h3>问哪个点数</h3><span className="tg-opts" data-many="rank">{RANKS.map(x => <button type="button" key={x} aria-pressed={n === x} onClick={() => { cue("tap"); setN(x); }}>{rankText(x)}</button>)}</span></>}
    <button type="button" className="tg-btn main" disabled={busy || !!why || me < 0} onClick={() => go(m)}>{why || "问大家同不同意"}</button></div>;
}
