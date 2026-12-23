/** 画物语的牌桌：整局在一盏纸雕灯里。上面是分数和线索，中间是说书台和图，下面是手牌或选票。做法见 docs/hua-wu-yu/画面.md。 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { soundOn, setSoundOn } from "../drawing/feel.ts";
import { RollingNumber, useTurnAlert } from "../feel/index.ts";
import { Fx } from "../dd/fx.ts";
import type { HWSnapshot } from "../../../../packages/shared/src/hw-protocol.ts";
import { MAX_CLUE_LEN, partnerOf, type HWRound, type HWVariant } from "../../../../packages/hua-wu-yu/src/index.ts";
import { openMs, revealPlan, starSlot } from "../../../../packages/hua-wu-yu/src/show.ts";
import type { useHWRoom } from "./hw-net.ts";
import { Back, Card, Face, Preview, artUrl, calm, flyIn, ink, pack, pc, rectOf, toss, useBox, useCardGesture } from "./parts.tsx";
import { Scene, type Mood } from "./Scene.tsx";
import { buzz, cue } from "./sfx.ts";
import { RulesText, VNAME } from "./rules.tsx";
import { Final } from "./Final.tsx";

export type Room = ReturnType<typeof useHWRoom>;
export type View = NonNullable<HWSnapshot["view"]>;
export type NameOf = (i: number) => string;
const PAPER = ["#ffd35c", "#f3ae1b", "#fff0c4", "#d8431f", "#7c93e0"];

/* ---------- 倒计时 ---------- */
function Countdown({ deadline, offset, urgent }: { deadline: number | null; offset: number; urgent: boolean }) {
  const [now, setNow] = useState(Date.now() + offset);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() + offset), 250); return () => clearInterval(t); }, [offset]);
  const total = useRef<{ d: number | null; t: number }>({ d: null, t: 1 });
  if (deadline && total.current.d !== deadline) total.current = { d: deadline, t: Math.max(1, deadline - now) };
  const left = deadline ? Math.max(0, Math.ceil((deadline - now) / 1000)) : 0;
  useEffect(() => { if (urgent && left > 0 && left <= 5) cue("tick"); }, [left, urgent]);
  if (!deadline) return null;
  const C = 2 * Math.PI * 15;
  return (
    <span className={"hw-ring" + (left <= 10 ? " low" : "")} role="timer" aria-label={`剩 ${left} 秒`}>
      <svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" className="bg" /><circle cx="18" cy="18" r="15" className="fg" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0, Math.min(1, (deadline - now) / total.current.t)))} /></svg>
      <b>{left}</b>
    </span>
  );
}

/* ---------- 揭晓演到哪一步 ---------- */
interface Prog { key: number; votes: number; owners: number; star: boolean; score: boolean; done: boolean }
const FULL = { votes: 99, owners: 99, star: true, score: true, done: true };
function useReveal(v: View, live: boolean) {
  const l = v.phase === "REVEAL" ? v.last : null, key = l ? v.round : 0;
  const zero: Prog = live ? { key, votes: 0, owners: 0, star: false, score: false, done: false } : { key, ...FULL };
  const [p, setP] = useState<Prog>({ key: -1, ...FULL });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    if (!l) return;
    setP(zero);
    if (!live) return;
    const plan = revealPlan(l), cast = [...l.votes, ...(l.votes2 ?? [])].filter((x) => x !== null).length;
    const at = (ms: number, f: (q: Prog) => Partial<Prog>, c?: () => void) => timers.current.push(setTimeout(() => { c?.(); setP((q) => (q.key === key ? { ...q, ...f(q) } : q)); }, ms));
    if (l.kind !== "void") {
      cue("hush");
      for (let i = 0; i < cast; i++) at(plan.votesAt + i * plan.voteGap + 520, (q) => ({ votes: q.votes + 1 }), () => cue("token", i));
      const count = (k: number) => [...l.votes, ...(l.votes2 ?? [])].filter((x) => x === k).length;
      plan.order.forEach((k, i) => at(plan.ownersAt + i * plan.ownerGap, () => ({ owners: i + 1 }), () => cue(count(k) && l.kind !== "party" ? "fooled" : "owner")));
      at(plan.storyAt, () => ({ star: true }), () => cue(l.kind === "none" ? "riddle" : "story"));
      at(plan.scoreAt, () => ({ score: true }));
    }
    at(plan.end, () => FULL);
    return () => { timers.current.forEach(clearTimeout); timers.current = []; };
  }, [key]);
  const skip = () => { timers.current.forEach(clearTimeout); timers.current = []; document.querySelectorAll(".hw-game .hw-toss").forEach((e) => e.remove()); setP({ key, ...FULL }); };
  return [p.key === key ? p : zero, skip] as const;
}

/* ---------- 整桌 ---------- */
export function Game({ room, s, v }: { room: Room; s: HWSnapshot; v: View }) {
  const me = s.mySeat!, name: NameOf = (i) => v.players[i]?.name ?? "", isT = me === v.storyteller;
  const root = useRef<HTMLElement>(null), topRef = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), fx = useRef<Fx | null>(null);
  const key = v.round + ":" + v.phase, boot = useRef(key);
  const live = key !== boot.current && !calm(); // 刷新回来的那一步不重演
  const [prog, skip] = useReveal(v, live);
  const [panel, setPanel] = useState<null | "log" | "rules" | "gains">(null);
  const known = useRef<Set<string> | null>(null);
  const kb = useKeyboard();
  const myTurn = (isT && v.phase === "TELL") || (v.phase === "SUBMIT" && v.canSubmit) || (v.phase === "VOTE" && v.voters.includes(me) && !v.voted[me]);
  const { turnFlash } = useTurnAlert(myTurn, { bannerRef: topRef });
  useEffect(() => { fx.current = canvas.current && new Fx(canvas.current); return () => fx.current?.stop(); }, []);
  // 开大图、开菜单时换了阶段，别挡着新画面
  useEffect(() => { if (v.phase === "FINISHED") setPanel(null); }, [v.phase]);
  // 别人交了图：从他的名牌飞到桌上
  const before = useRef(v.submitted);
  useEffect(() => {
    const old = before.current; before.current = v.submitted;
    if (v.phase !== "SUBMIT") return;
    v.submitted.forEach((x, i) => {
      if (!x || old[i] || i === me) return;
      cue("whoosh");
      toss(root.current, "back", rectOf(`[data-seat="${i}"]`, root.current), rectOf(".hw-pile", root.current), { spin: 200, k0: 0.6, k1: 0.8, done: () => cue("drop") });
    });
  }, [v.submitted.join(), v.phase]);
  if (v.phase === "FINISHED") return <Final room={room} v={v} me={me} host={s.hostId === s.players[me]?.id} name={name} live={live} />;
  const l = v.phase === "REVEAL" ? v.last : null;
  const score = l && !prog.score ? v.score.map((x, i) => x - l.gains[i]) : v.score;
  const mood: Mood = !l || l.kind === "void" ? "night" : !prog.star ? "hush" : l.kind === "none" ? "hush" : "gold";
  const table = v.phase === "VOTE" || (l && l.kind !== "void");
  return (
    <main ref={root} className={"hw-app hw-game phase-" + v.phase.toLowerCase() + (kb ? " typing" : "")} style={{ "--kb": kb + "px" } as CSSProperties}>
      <Scene mood={mood} moon={Math.max(...score) / v.target} />
      <header ref={topRef} className={"hw-top" + (turnFlash ? " feel-turn-flash" : "")}>
        <a className="hw-back inline" href="/">‹ 大厅</a>
        <div className="hw-status">
          <b>第 {v.round} 轮{v.variant !== "classic" && <small className="hw-vtag">{VNAME[v.variant]}</small>}</b>
          <span>{statusLine(v, me, name)}</span>
        </div>
        <Countdown deadline={s.deadline} offset={room.offset.current} urgent={myTurn} />
        <button type="button" className="hw-chip" onClick={() => setPanel("log")}>菜单</button>
      </header>
      <Players v={v} me={me} name={name} score={score} gains={l && prog.score ? l.gains : null} why={l && prog.score ? (i) => gainWhy(l, i, v.variant) : null} />
      <section className="hw-main">
        <Clue v={v} name={name} isT={isT} live={live} />
        {table
          ? <TableTop key={"t" + v.round} room={room} v={v} me={me} name={name} live={live} prog={prog} skip={skip} root={root} fx={fx} onGains={() => setPanel("gains")} />
          : l ? <Void room={room} v={v} me={me} name={name} />
          : <Board key={"b" + key} room={room} v={v} me={me} name={name} known={known} root={root} typing={!!kb} />}
      </section>
      <canvas ref={canvas} className="hw-fx" aria-hidden="true" />
      {v.phase === "TELL" && (live || v.round === 1) && <Turn key={v.round} v={v} me={me} name={name} />}
      {panel && (
        <div className="hw-sheet" role="dialog" onClick={(e) => e.target === e.currentTarget && setPanel(null)}>
          <div className="hw-sheet-body">
            <div className="hw-row">
              {panel === "gains" ? <h2 className="hw-h">这一轮的得分</h2> : (
                <div className="hw-tabs" role="tablist">
                  <button type="button" role="tab" aria-selected={panel === "log"} className={panel === "log" ? "on" : ""} onClick={() => setPanel("log")}>每轮记录</button>
                  <button type="button" role="tab" aria-selected={panel === "rules"} className={panel === "rules" ? "on" : ""} onClick={() => setPanel("rules")}>怎么玩</button>
                </div>
              )}
              <button type="button" className="hw-secondary small" onClick={() => setPanel(null)}>{panel === "gains" ? "关闭明细" : "关闭菜单"}</button>
            </div>
            {panel === "gains" ? l && <ul className="hw-gains">{l.gains.map((g, i) => <li key={i}><Face i={i} name={name(i)} small /><b>{i === me ? "我" : name(i)}</b><em>+{g}</em><small>{g ? gainWhy(l, i, v.variant) : "没得分"}</small></li>)}</ul> : <>
              <SoundButton />
              {panel === "rules" ? <RulesText variant={v.variant} /> : <History log={v.log} name={name} />}
            </>}
          </div>
        </div>
      )}
    </main>
  );
}
function SoundButton() {
  const [on, set] = useState(soundOn());
  return <button type="button" className="hw-ghost small hw-sound" aria-pressed={on} onClick={() => { setSoundOn(!on); set(!on); }}>{on ? "音效：开（点一下关闭）" : "音效：关（点一下打开）"}</button>;
}
/** 手机键盘占了多高 */
function useKeyboard() {
  const [kb, set] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const read = () => { const h = innerHeight - vv.height * vv.scale; const typing = h > 120 && document.activeElement instanceof HTMLInputElement; set(typing ? Math.round(h) : 0); if (typing) scrollTo(0, 0); };
    vv.addEventListener("resize", read); vv.addEventListener("scroll", read);
    return () => { vv.removeEventListener("resize", read); vv.removeEventListener("scroll", read); };
  }, []);
  return kb;
}

/** 交图阶段还在等谁（组队按队显示） */
function submitWaiting(v: View, me: number, name: NameOf) {
  const nm = (i: number) => (i === me ? "你" : name(i)), n = v.players.length;
  if (v.variant === "teams") {
    const half = n / 2, out: string[] = [], p = partnerOf(n, v.storyteller);
    if (!v.submitted[p]) out.push(nm(p));
    for (let t = 0; t < half; t++) if (t !== v.storyteller % half && !v.submitted[t] && !v.submitted[t + half]) out.push(`${nm(t)}/${nm(t + half)}`);
    return out;
  }
  return v.players.map((_, i) => i).filter((i) => (v.variant === "party" || i !== v.storyteller) && !v.submitted[i]).map(nm);
}
const listed = (a: string[]) => (a.length > 3 ? `${a.slice(0, 2).join("、")} 等 ${a.length} 人` : a.join("、"));
function statusLine(v: View, me: number, name: NameOf) {
  const t = v.storyteller === me ? "你" : name(v.storyteller);
  if (v.phase === "TELL") return v.storyteller === me ? (v.variant === "party" ? "轮到你出题：先说一句线索" : "轮到你说书：选一张图，说一句线索") : v.variant === "party" ? `${t} 在想线索` : `${t} 在挑图想线索`;
  if (v.phase === "SUBMIT") return `等 ${listed(submitWaiting(v, me, name)) || "—"} 交图`;
  if (v.phase === "VOTE") return `等 ${listed(v.voters.filter((i) => !v.voted[i]).map((i) => (i === me ? "你" : name(i)))) || "—"} 投票`;
  if (v.phase === "REVEAL") return `揭晓 · ${v.ready.length}/${v.players.length} 人看完了`;
  return "";
}

function Players({ v, me, name, score, gains, why }: { v: View; me: number; name: NameOf; score: number[]; gains: number[] | null; why: ((i: number) => string) | null }) {
  const n = v.players.length;
  return (
    <ol className={"hw-players" + (n > 6 ? " two" : "")} aria-label="分数" style={{ "--cols": n > 6 ? Math.ceil(n / 2) : n } as CSSProperties}>
      {v.players.map((_, i) => {
        const done = v.phase === "SUBMIT" ? v.submitted[i] : v.phase === "VOTE" ? v.voted[i] : v.phase === "REVEAL" ? v.ready.includes(i) : false;
        const teller = i === v.storyteller;
        return (
          <li key={i} data-seat={i} className={(teller ? "teller " : "") + (i === me ? "me " : "") + (done ? "done " : "") + (gains?.[i] ? "gain" : "")} style={pc(i)}>
            <Face i={i} name={name(i)} />
            {done && <em key={v.phase} className={"hw-did " + v.phase.toLowerCase()} aria-label={v.phase === "SUBMIT" ? "已交图" : v.phase === "VOTE" ? "已投票" : "看完了"}>{v.phase === "SUBMIT" ? "" : v.phase === "VOTE" ? "★" : "✓"}</em>}
            <span className="hw-pname">{i === me ? "我" : name(i)}</span>
            <b><RollingNumber value={score[i]} /></b>
            <span className="hw-track" aria-hidden="true"><i style={{ width: Math.min(100, (score[i] / v.target) * 100) + "%" }} /></span>
            {teller && <em className="hw-tag-teller">{v.variant === "party" ? "出题" : "说书"}</em>}
            {v.partner === i && <em className="hw-tag-team">队友</em>}
            {!!gains?.[i] && <em className="hw-plus">+{gains[i]}</em>}
            {why && !!gains?.[i] && <small className="hw-why">{why(i)}</small>}
          </li>
        );
      })}
    </ol>
  );
}

/** 新一轮：一条纸带写着轮到谁说书 */
function Turn({ v, me, name }: { v: View; me: number; name: NameOf }) {
  const [on, set] = useState(!calm());
  useEffect(() => { if (!on) return; cue("turn"); const t = setTimeout(() => set(false), 1900); return () => clearTimeout(t); }, []);
  if (!on) return null;
  const mine = v.storyteller === me;
  return (
    <div className={"hw-turn" + (mine ? " mine" : "")} aria-hidden="true">
      <div><small>第 {v.round} 轮</small><b>{mine ? (v.variant === "party" ? "轮到你出题" : "轮到你说书") : `${name(v.storyteller)} ${v.variant === "party" ? "出题" : "说书"}`}</b></div>
    </div>
  );
}

function Clue({ v, name, isT, live }: { v: View; name: NameOf; isT: boolean; live: boolean }) {
  const reveal = v.phase === "REVEAL";
  useEffect(() => { if (live && v.phase === "SUBMIT") cue("turn"); }, [v.phase === "SUBMIT"]);
  if (v.phase === "TELL" || (reveal && v.last?.kind === "void")) return null;
  const clue = reveal ? v.last?.clue ?? "" : v.clue, text = clue || (v.mode === "voice" ? "听 TA 说" : "—"), n = [...text].length;
  return (
    <div className={"hw-clue" + (n > 16 ? " long" : n > 9 ? " mid" : "")}>
      <span>{isT ? "你的线索" : `${name(v.storyteller)} 的线索`}</span>
      <q>{text}</q>
    </div>
  );
}

/* ---------- 说书、交图：上面是说书台，下面是手牌 ---------- */
function Board({ room, v, me, name, known, root, typing }: { room: Room; v: View; me: number; name: NameOf; known: React.MutableRefObject<Set<string> | null>; root: React.RefObject<HTMLElement | null>; typing: boolean }) {
  const [ref, box] = useBox<HTMLDivElement>();
  const isT = me === v.storyteller, party = v.variant === "party", tell = v.phase === "TELL", voice = v.mode === "voice";
  const [picks, setPicks] = useState<string[]>([]);
  const [clue, setClue] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [aim, setAim] = useState<"" | "on" | "over">("");
  const [sending, setSending] = useState(false);
  const fromRect = useRef(new Map<string, DOMRect>());
  const telling = tell && isT, picking = (telling && !party) || (!tell && v.canSubmit && !v.mySubmitted);
  const k = tell ? 1 : v.submitCount;
  const mine = v.mySubmitted ?? (v.myStoryCard ? [v.myStoryCard] : null);
  const needHand = !mine;

  // 只有新摸到的牌才从天上落下来
  const handRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const old = known.current; known.current = new Set(v.hand);
    if (calm() || !box.w || !handRef.current) { if (!box.w) known.current = old; return; }
    let i = 0;
    handRef.current.querySelectorAll<HTMLElement>(".hw-card").forEach((el) => {
      if (old?.has(el.dataset.card!)) return;
      const d = (old ? 500 : 900) + i++ * 90;
      el.animate([{ transform: "translateY(-70vh) rotate(-18deg)", opacity: 0 }, { transform: "translateY(6px) rotate(2deg)", opacity: 1, offset: 0.75 }, { transform: "none" }], { duration: 560, delay: d, easing: "cubic-bezier(.2,.7,.3,1)", fill: "backwards" });
      setTimeout(() => cue("drop"), d + 400);
    });
  }, [box.w > 0]);
  // 选中的图从手里飞上说书台
  useLayoutEffect(() => {
    for (const id of picks) { const r = fromRect.current.get(id); if (r) { flyIn(ref.current?.querySelector(`.hw-slot [data-card="${id}"]`) as HTMLElement, r, { ms: 360, turn: -5 }); fromRect.current.delete(id); } }
  }, [picks]);

  const place = (id: string, el: HTMLElement | null) => {
    if (el) fromRect.current.set(id, el.getBoundingClientRect());
    const next = picks.includes(id) ? picks : picks.length < k ? [...picks, id] : [...picks.slice(1), id];
    setPicks(next); cue("drop"); buzz(10);
    return next;
  };
  const len = [...clue.trim()].length;
  const problem = picking && picks.length < k ? (k === 1 ? "先点一张图" : `再选 ${k - picks.length} 张`) : telling && !voice && !len ? "写一句线索" : len > MAX_CLUE_LEN ? `线索最多 ${MAX_CLUE_LEN} 个字` : "";
  const send = async (cards = picks) => {
    if (room.pending || sending) return;
    setSending(true); cue("commit"); buzz([12, 40, 18]);
    const from = rectOf(".hw-slot", ref.current);
    const ok = await room.act(tell ? { type: "TELL", ...(party ? {} : { card: cards[0] }), clue: clue.trim() } : { type: "SUBMIT", cards });
    if (ok && !tell) toss(root.current, "back", from, rectOf(".hw-pile", root.current), { spin: 160, k0: 1.2, k1: 0.8, done: () => cue("drop") });
    setSending(false);
  };
  const submit = () => { if (!problem) void send(); };
  const bind = useCardGesture({
    canDrag: () => picking && !sending,
    onTap: (i, el) => { const id = v.hand[i]; if (!picking) { cue("pick"); setOpen(id); } else if (picks.includes(id)) setOpen(id); else place(id, el); },
    onHold: (i) => { buzz(12); setOpen(v.hand[i]); },
    onDrag: (on, over) => setAim(on ? (over?.closest(".hw-altar") ? "over" : "on") : ""),
    onDrop: (i, over, dy, el) => {
      if (!over?.closest(".hw-altar") && dy > -80) return false;
      const next = place(v.hand[i], el);
      if (!tell && k === 1) void send(next); // 交图：拖上去就交
      return true;
    },
  });

  // 排版：先保证手牌够大，剩下的高度给说书台
  const W = box.w, pileH = tell ? 0 : 50, side = box.h < 330 && W > 520;
  const R = box.h - (side ? 26 : 34) - (side ? 0 : pileH + 18);
  const n = v.hand.length, showHand = needHand && !typing && (!telling || !party);
  const hand = side ? pack(n, W * 0.72, R, 8) : pack(n, W, R * (picking ? 0.7 : 0.76), W > 700 ? 14 : 8, 0, 230);
  const handH = showHand ? Math.ceil(n / hand.cols) * (hand.w * 1.5) + (Math.ceil(n / hand.cols) - 1) * 8 : 0;
  const count = mine?.length ?? k;
  const slotW = Math.floor(side ? Math.min(((showHand ? W * 0.25 : W) - 10 * count) / count, (R - pileH) / 1.5) : Math.min((R - handH - 14) / 1.5, (W - 12 * (count - 1)) / count, showHand ? hand.w * 1.5 : 300));
  const waitingFor = submitWaiting(v, me, name);
  const teamWait = !tell && !isT && !v.canSubmit && !v.mySubmitted;

  const lead = telling ? (party ? "先说一句大家能联想到很多画面的话，再和大家一起挑图" : picks.length ? "就是这张？写下线索；点它看大图" : "点一张想讲的图，或把它拖上来")
    : tell ? (party ? `${name(v.storyteller)} 在想线索，想好后大家都挑一张` : "趁现在看看自己的图，点一下放大")
    : mine ? (isT ? `大家正挑图混进来${waitingFor.length ? `，还差 ${listed(waitingFor)}` : ""}` : `已经交了${waitingFor.length ? `，还差 ${listed(waitingFor)}` : ""}`)
    : teamWait ? (v.partner === v.storyteller ? `队友 ${name(v.partner!)} 说书，你们队这轮不交图也不投票` : `队友 ${name(v.partner!)} 交了图，这一轮由你投票`)
    : v.variant === "teams" && v.partner !== null && v.partner !== v.storyteller ? `和 ${name(v.partner)} 商量好：谁先交谁出图，另一个投票`
    : k === 2 ? "挑两张最像线索的图" : party ? "挑最像线索的图，往上拖直接交" : "挑一张最像线索的图骗票，往上拖直接交";
  return (
    <>
      <div ref={ref} className={"hw-board" + (side ? " side" : "") + (aim ? " aim-" + aim : "")} style={{ "--hw": hand.w + "px", "--hc": hand.cols, "--sw": Math.max(24, slotW) + "px" } as CSSProperties}>
        <p className="hw-lead">{lead}</p>
        <div className="hw-altar">
          {!tell && <Pile v={v} />}
          <div className="hw-slots">
            {mine ? mine.map((id) => <div key={id} className="hw-slot full"><Card id={id} tag={isT && !party ? "你的图" : "你交的"} onClick={() => setOpen(id)} /></div>)
              : picking ? Array.from({ length: k }, (_, i) => (
                <div key={i} className={"hw-slot" + (picks[i] ? " full" : "")}>
                  {picks[i] ? <><Card key={picks[i]} id={picks[i]} onClick={() => setOpen(picks[i])} /><button type="button" className="hw-undo" aria-label="放回手里" onClick={() => { cue("back"); setPicks(picks.filter((x) => x !== picks[i])); }}>×</button></>
                    : <span className="hw-slot-hint">{tell ? "要讲的图" : k === 1 ? "要交的图" : `第 ${i + 1} 张`}</span>}
                </div>
              ))
              : <div className="hw-slot full thinking"><Back />{tell && <span className="hw-think"><i /><i /><i /></span>}</div>}
          </div>
        </div>
        {showHand && <div ref={handRef} className={"hw-grid hw-hand" + (picking ? "" : " idle")}>{v.hand.map((id, i) => <Card key={id} id={id} className={picks.includes(id) ? "gone" : ""} aria-pressed={picks.includes(id)} {...bind(i)} />)}</div>}
      </div>
      {open && <Preview ids={mine ?? v.hand} index={Math.max(0, (mine ?? v.hand).indexOf(open))} onIndex={(i) => setOpen((mine ?? v.hand)[i])} onClose={() => setOpen(null)} clue={tell ? undefined : v.clue}
        action={picking ? (i) => (picks.includes(v.hand[i]) ? { label: "放回手里", run: () => setPicks(picks.filter((x) => x !== v.hand[i])) } : { label: tell ? "选这张来讲" : "选这张", run: () => place(v.hand[i], null) }) : undefined} />}
      {(telling || picking) && (
        <div className="hw-dock">
          {telling && <div className="hw-input"><ImeInput value={clue} onValue={setClue} onEnter={submit} placeholder={voice ? "说出线索（也可以写在这里）" : "一句线索：一个词、一句诗都行"} /><span className={"hw-count" + (len > MAX_CLUE_LEN ? " over" : "")}>{len}/{MAX_CLUE_LEN}</span></div>}
          <button className={"hw-primary wide" + (!problem ? " ready" : "")} disabled={!!problem || room.pending || sending} onClick={submit}>
            {sending ? "交出中…" : problem || (telling ? (len ? (party ? "就出这句线索" : "用这张图说这句话") : party ? "我说完线索了" : "我说完线索了，用这张图") : k === 1 ? "暗中交出这张图" : "暗中交出这两张图")}
          </button>
        </div>
      )}
    </>
  );
}

/** 桌上已经交出的图（背面朝上），还没交的留空位 */
function Pile({ v }: { v: View }) {
  const n = v.players.length;
  let slots: boolean[];
  if (v.variant === "party") slots = v.players.map((_, i) => !!v.submitted[i]);
  else if (v.variant === "teams") { slots = [true, !!v.submitted[partnerOf(n, v.storyteller)]]; for (let t = 0; t < n / 2; t++) if (t !== v.storyteller % (n / 2)) slots.push(!!v.submitted[t] || !!v.submitted[t + n / 2]); }
  else { slots = [true]; v.players.forEach((_, i) => { if (i !== v.storyteller) for (let k = 0; k < v.submitCount; k++) slots.push(!!v.submitted[i]); }); }
  const got = slots.filter(Boolean).length;
  return <div className="hw-pile" aria-label={`桌上有 ${got} 张图，一共 ${slots.length} 张`}>{slots.map((_, i) => (i < got ? <Back key={i} /> : <i key={i} className="hw-pile-slot" />))}<span>{got}/{slots.length}</span></div>;
}

/** 中文输入法安全的输入框：组字时不截断、不响应回车 */
function ImeInput({ value, onValue, onEnter, placeholder }: { value: string; onValue: (v: string) => void; onEnter: () => void; placeholder: string }) {
  const composing = useRef(false);
  return <input value={value} onChange={(e) => onValue(e.target.value)} onCompositionStart={() => (composing.current = true)} onCompositionEnd={(e) => { composing.current = false; onValue(e.currentTarget.value); }}
    onKeyDown={(e) => { if (e.key === "Enter" && !composing.current && !e.nativeEvent.isComposing) onEnter(); }} placeholder={placeholder} enterKeyHint="send" autoComplete="off" autoCorrect="off" spellCheck={false} />;
}

/* ---------- 摊图、投票、揭晓：同一张桌面，图不挪位置 ---------- */
function TableTop({ room, v, me, name, live, prog, skip, root, fx, onGains }: { room: Room; v: View; me: number; name: NameOf; live: boolean; prog: Prog; skip: () => void; root: React.RefObject<HTMLElement | null>; fx: React.RefObject<Fx | null>; onGains: () => void }) {
  const [ref, box] = useBox<HTMLDivElement>();
  const l = v.phase === "REVEAL" ? v.last! : null, ids = l ? l.table.map((t) => t.card) : v.table, n = ids.length;
  const isT = me === v.storyteller, party = v.variant === "party", voted = v.voted[me];
  const [opening, setOpening] = useState(live && !l);
  const [picks, setPicks] = useState<number[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [hover, setHover] = useState(-1);
  const gap = box.w > 700 ? 16 : 9, fit = pack(n, box.w, box.h - 44, gap, 26, 300);
  const cell = (i: number) => ref.current?.querySelector(`[data-slot="${i}"]`) as HTMLElement | null;

  // 开场：图叠在一起洗乱，发到各自的位置，再逐张翻开
  useLayoutEffect(() => {
    if (!opening || !box.w) return;
    const host = ref.current!.getBoundingClientRect(), cx = host.left + host.width / 2, cy = host.top + host.height * 0.45;
    cue("shuffle");
    ids.forEach((_, i) => {
      const el = cell(i)!, r = el.getBoundingClientRect(), x = cx - r.left - r.width / 2, y = cy - r.top - r.height / 2, a = (i / n) * 6.3;
      el.animate([
        { transform: `translate(${x}px,${y}px) rotate(${(i % 5) * 7 - 14}deg)`, easing: "ease-in-out" },
        { transform: `translate(${x + Math.cos(a) * 60}px,${y + Math.sin(a) * 34}px) rotate(${i * 47 % 60 - 30}deg)`, offset: 0.3, easing: "ease-in-out" },
        { transform: `translate(${x - Math.sin(a) * 50}px,${y + Math.cos(a) * 26}px) rotate(${i * 31 % 40 - 20}deg)`, offset: 0.55, easing: "cubic-bezier(.3,.8,.3,1)" },
        { transform: "none" },
      ], { duration: 1050 + i * 40, fill: "backwards" });
      el.querySelector(".hw-flip")!.animate([{ transform: "perspective(900px) rotateY(180deg)" }, { transform: "perspective(900px) rotateY(0deg)" }], { duration: 480, delay: 950 + i * 130, easing: "cubic-bezier(.3,.7,.2,1)", fill: "backwards" });
      if (i < 12) setTimeout(() => cue("flip", i), 1050 + i * 130);
    });
    const t = setTimeout(() => setOpening(false), openMs(n) - 200);
    return () => clearTimeout(t);
  }, [box.w > 0]);

  // 投票
  const mine = new Set(v.mySlots), canVote = !l && v.voters.includes(me) && !voted, need = v.variant === "double" || (party && isT) ? 2 : 1;
  const blocked = (i: number) => !party && mine.has(i);
  const zoomFirst = fit.w < 112; // 图小的时候先看大图，在大图里投
  const placed = voted ? [v.myVote, v.variant === "double" ? v.myVote2 : party && isT ? v.myTrap : null].filter((x): x is number => x !== null) : picks;
  const isTrap = (j: number) => party && isT && j === 1;
  const put = (i: number, from?: DOMRect) => {
    if (!canVote || blocked(i)) return;
    const j = picks.length < need ? picks.length : need === 1 ? 0 : 1;
    const a = from ?? rectOf(`[data-token="${j}"]`, root.current);
    cue("token", j); buzz(12);
    setPicks((p) => (need === 1 ? [i] : p.length < 2 ? [...p, i] : party ? [p[0], i] : [p[1], i]));
    requestAnimationFrame(() => { const el = cell(i)?.querySelector<HTMLElement>(".hw-ballots :last-child"); flyIn(el ?? null, a, { ms: 340, turn: -60 }); });
  };
  const cast = async () => { if (picks.length !== need || room.pending) return; cue("commit"); buzz([14, 40, 22]); await room.act(need === 2 ? { type: "VOTE", slot: picks[0], slot2: picks[1] } : { type: "VOTE", slot: picks[0] }); };
  const tap = (i: number) => {
    if (l && !prog.done) return skip();
    if (opening) return;
    if (!canVote || blocked(i) || zoomFirst || (need === 1 && picks[0] === i)) { cue("pick"); setOpen(i); } else put(i);
  };
  const cardBind = useCardGesture({ onTap: tap, onHold: (i) => { if (!opening && (!l || prog.done)) setOpen(i); } });
  const tokenBind = useCardGesture({
    onTap: () => {}, canDrag: () => canVote && !opening,
    onDrag: (on, over) => setHover(on ? Number((over?.closest("[data-slot]") as HTMLElement | null)?.dataset.slot ?? -1) : -1),
    onDrop: (_, over, __, el) => { const s = (over?.closest("[data-slot]") as HTMLElement | null)?.dataset.slot; if (s === undefined || blocked(+s)) return false; put(+s, el.getBoundingClientRect()); return true; },
  });

  // 揭晓：选票从名牌飞到图上，分数从图上飞回名牌
  const star = l ? starSlot(l) : -1, plan = useMemo(() => (l ? revealPlan(l) : null), [!!l]);
  const ballots = useMemo(() => (l ? [...l.votes, ...(l.votes2 ?? [])].map((slot, i) => ({ slot, seat: i % l.votes.length })).filter((x): x is { slot: number; seat: number } => x.slot !== null) : []), [!!l]);
  useEffect(() => { if (l) { setOpen(null); setOpening(false); } }, [!!l]);
  useEffect(() => {
    if (!l || !live || !plan) return;
    ballots.forEach((b, i) => toss(root.current, "star", rectOf(`[data-seat="${b.seat}"] .hw-face`, root.current), cell(b.slot)?.querySelector(".hw-voters")?.getBoundingClientRect(), { delay: plan.votesAt + i * plan.voteGap, ms: 520, html: "★", color: ink(b.seat), spin: 240, k1: 0.8 }));
  }, [!!l]);
  useEffect(() => {
    if (!l || !live || prog.done || !prog.star) return;
    const f = fx.current, el = cell(star);
    if (!f || !el) return;
    const p = f.at(el, 0.5, 0.42);
    f.ring(p.x, p.y, p.w * 1.1, l.kind === "none" ? "#b79be0" : "#ffe79c", 900);
    if (l.kind !== "none") { f.burst("star", p.x, p.y, { count: 34, colors: PAPER, speed: 420, size: 10, life: 1300 }); f.burst("paper", p.x, p.y, { count: 46, colors: PAPER, speed: 520, size: 8, life: 1900 }); buzz(l.gains[me] ? [20, 40, 30] : 14); }
  }, [prog.star]);
  useEffect(() => {
    if (!l || !live || prog.done || !prog.score) return;
    let k = 0;
    l.gains.forEach((g, i) => {
      if (!g) return;
      const own = l.kind === "party" ? l.votes[i] : l.votes[i] === star || i === l.storyteller ? star : l.table.findIndex((t) => t.owner === i), d = k++ * 90;
      toss(root.current, "plus", cell(own ?? star)?.getBoundingClientRect() ?? cell(star)?.getBoundingClientRect(), rectOf(`[data-seat="${i}"]`, root.current), { html: "+" + g, delay: d, ms: 640, k1: 0.7, done: () => cue("score", i === me ? 7 : 2) });
    });
  }, [prog.score]);

  const ownerShown = (i: number) => !!l && (i === star ? prog.star : plan!.order.indexOf(i) < prog.owners);
  const trapShown = (i: number) => !!l && party && l.trap === i && prog.star;
  const count = (i: number) => ballots.filter((b) => b.slot === i).length;
  const ownLabel = v.variant === "teams" ? "你们队的" : isT && !party ? "你的图" : "你交的";
  const tag = (i: number): ReactNode => {
    if (l) return ownerShown(i) ? <span className="hw-owner" data-i={[...name(l.table[i].owner)][0]} style={pc(l.table[i].owner)}>{i === star && !party && <small>说书 · </small>}<span>{l.table[i].owner === me ? "我" : name(l.table[i].owner)}</span></span> : undefined;
    return mine.has(i) ? ownLabel : <span className="hw-num">{i + 1}</span>;
  };
  const verdict = !l ? "" : party ? `最多人选了${l.table[star].owner === me ? "你" : " " + name(l.table[star].owner) + " "}的图` : l.kind === "all" ? "全被看穿，太直白了" : l.kind === "none" ? "没有人懂，太玄了" : v.variant === "teams" ? "有的队懂，有的队没懂" : `${new Set(ballots.filter((b) => b.slot === star).map((b) => b.seat)).size} 个人懂了`;
  const lead = l ? (prog.star ? verdict : prog.owners ? "混进来的是这些…" : "看看大家投了哪张…")
    : opening ? "把图洗乱，摊开…"
    : !canVote ? (voted ? "投好了，等其他人" : v.variant === "teams" ? "你们队这一轮不投票" : "大家正在找你的那张")
    : party ? (isT ? (picks.length ? "再放一个陷阱：投中它的人不得分" : "先投最多人会选的那张，再埋陷阱") : "投最多人会选的那张，可以投自己的")
    : zoomFirst ? "哪张是说书人的？点开大图来投" : need === 2 ? "两票可以分开投，也可以押同一张" : "哪张是说书人的？点它，或把选票拖过去";
  const pending = v.voters.filter((i) => !v.voted[i]);
  const ready = v.ready.includes(me), over = v.score.some((x) => x >= v.target);
  const label = () => {
    if (room.pending) return "投票中…";
    if (picks.length < need) return party && isT && picks.length ? "还差一个陷阱" : need - picks.length === 2 ? (party ? "先放一票，再埋陷阱" : "还有两票没放") : need === 2 ? "还有一票没放" : "先选一张图";
    if (party && isT) return `投第 ${picks[0] + 1} 张，陷阱在第 ${picks[1] + 1} 张`;
    return need === 2 ? (picks[0] === picks[1] ? `两票都押第 ${picks[0] + 1} 张` : `投第 ${picks[0] + 1} 张和第 ${picks[1] + 1} 张`) : `就投第 ${picks[0] + 1} 张`;
  };
  return (
    <>
      <div ref={ref} className={"hw-tabletop" + (l ? " reveal" : "") + (l && prog.star ? " lit" : "")} style={{ "--hw": fit.w + "px", "--hc": fit.cols, "--gap": gap + "px" } as CSSProperties} onClick={(e) => { if (l && !prog.done && e.target === e.currentTarget) skip(); }}>
        <p key={lead} className={"hw-lead" + (l && prog.star ? " hw-verdict " + l.kind : "")}>{lead}</p>
        <div className="hw-grid many">
          {ids.map((id, i) => (
            <div key={id} data-slot={i} className={"hw-cell" + (i === hover && !blocked(i) ? " hover" : "") + (l && i === star && prog.star ? " star" : "") + (l && !(i === star && prog.star) && (prog.star || !ownerShown(i)) ? " shade" : "") + (l && !prog.star && ownerShown(i) ? " fooled" : "") + (trapShown(i) ? " trap" : "") + (canVote && blocked(i) ? " mine" : "")}>
              {l && i === star && prog.star && l.kind !== "none" && <i className="hw-rays" />}
              <div className="hw-flip">
                <Card id={id} tag={tag(i)} {...cardBind(i)} />
                <Back />
                {!l && placed.some((x) => x === i) && <span className="hw-ballots">{placed.map((x, j) => (x === i ? <button key={j} type="button" className={"hw-ballot" + (isTrap(j) ? " trap" : "") + (voted ? " cast" : "")} style={pc(me)} disabled={!canVote} aria-label="收回这一票" onClick={() => { cue("back"); setPicks(party ? picks.slice(0, j) : picks.filter((_, q) => q !== j)); }}>{isTrap(j) ? "✕" : "★"}</button> : null))}</span>}
                {l && !party && i !== star && ownerShown(i) && count(i) > 0 && <span className="hw-stamp">骗到 {count(i)} 票</span>}
                {trapShown(i) && <span className="hw-stamp">陷阱</span>}
              </div>
              <div className="hw-voters" style={{ "--n": count(i) } as CSSProperties}>{l && ballots.map((b, j) => (b.slot === i && j < prog.votes ? <Face key={j} i={b.seat} name={name(b.seat)} small /> : null))}</div>
            </div>
          ))}
        </div>
      </div>
      {open !== null && <Preview ids={ids} index={open} onIndex={setOpen} onClose={() => setOpen(null)} clue={l?.clue ?? v.clue} tags={(i) => <>{tag(i)}{l && <span className="hw-preview-voters">{count(i) ? "投它的：" + ballots.filter((b) => b.slot === i).map((b) => (b.seat === me ? "我" : name(b.seat))).join("、") : "没人投它"}</span>}</>}
        action={canVote ? (i) => (blocked(i) ? { label: "", disabled: v.variant === "teams" ? "不能投自己队的图" : "不能投自己交的图" } : { label: party && isT ? (picks.length ? `把陷阱埋在第 ${i + 1} 张` : `投第 ${i + 1} 张`) : need === 2 ? `放一票到第 ${i + 1} 张` : `选第 ${i + 1} 张`, run: () => put(i) }) : undefined} />}
      <div className="hw-dock row">
        {l ? (
          prog.done ? <>
            <button type="button" className={"hw-mygain" + (l.gains[me] ? "" : " zero")} onClick={onGains}><b>{l.gains[me] ? `你 +${l.gains[me]}` : "你没得分"}</b><small>{gainWhy(l, me, v.variant) || "看大家的得分"} ›</small></button>
            <button className="hw-primary ready" disabled={ready || room.pending} onClick={() => { cue("pick"); void room.act({ type: "NEXT" }); }}>{ready ? `等其他人 ${v.ready.length}/${v.players.length}` : over ? "去看总结算" : "看完了，下一轮"}</button>
          </> : <button type="button" className="hw-secondary wide" onClick={skip}>跳过演出</button>
        ) : canVote ? <>
          <div className="hw-tray">{Array.from({ length: need }, (_, j) => <span key={j} className="hw-tray-slot">{j >= picks.length && <button type="button" data-token={j} className={"hw-ballot" + (isTrap(j) ? " trap" : "")} style={pc(me)} aria-label={isTrap(j) ? "陷阱，拖到图上" : "选票，拖到图上"} {...tokenBind(j)}>{isTrap(j) ? "✕" : "★"}</button>}</span>)}</div>
          <button className={"hw-primary" + (picks.length === need ? " ready" : "")} disabled={picks.length !== need || room.pending || opening} onClick={cast}>{label()}</button>
        </> : <p className="hw-waiting">{pending.length ? <>还没投：{pending.slice(0, 7).map((i) => <Face key={i} i={i} name={name(i)} small />)}{pending.length > 7 && `等 ${pending.length} 人`}</> : "马上揭晓"}</p>}
      </div>
    </>
  );
}

function Void({ room, v, me, name }: { room: Room; v: View; me: number; name: NameOf }) {
  const ready = v.ready.includes(me);
  return (
    <>
      <div className="hw-void"><Back /><b>这一轮作废</b><p>{v.storyteller === me ? "你" : name(v.storyteller)}没来得及说书，大家都不得分</p></div>
      <div className="hw-dock"><button className="hw-primary wide ready" disabled={ready || room.pending} onClick={() => room.act({ type: "NEXT" })}>{ready ? `等其他人 ${v.ready.length}/${v.players.length}` : "下一轮"}</button></div>
    </>
  );
}

/* ---------- 得分理由、记录 ---------- */
export function gainWhy(l: HWRound, i: number, variant: HWVariant) {
  if (l.kind === "void") return "";
  if (l.kind === "party") { const x = l.votes[i]; return x === null ? "没投票" : x === l.trap ? "投中了陷阱" : l.gains[i] ? `投的图得了 ${l.votes.filter((y) => y === x).length} 票` : "只有自己投它"; }
  const storySlot = l.table.findIndex((t) => t.owner === l.storyteller);
  if (variant === "teams") return i === l.storyteller || partnerOf(l.votes.length, l.storyteller) === i ? "说书人队" : "队伍得分";
  const all = [...l.votes, ...(l.votes2 ?? [])];
  const fooled = all.filter((x, j) => x !== null && j % l.votes.length !== i && l.table[x].owner === i && l.table[x].owner !== l.storyteller).length;
  const hits = [l.votes[i], l.votes2?.[i] ?? null].filter((x) => x === storySlot).length, parts: string[] = [];
  if (i === l.storyteller) parts.push(l.kind === "some" ? "说得正好" : l.kind === "all" ? "太直白" : "太玄了");
  else if (variant === "double") { if (l.kind === "some") { if (hits) parts.push(`投中 ${hits} 票 +${hits * 3}`); } else parts.push(l.kind === "all" ? "票全投中 +4" : "没人投中 +2"); }
  else if (l.kind === "some") { if (hits) parts.push("猜中 +3"); } else parts.push(l.kind === "all" ? "都猜中 +2" : "没人猜中 +2");
  if (fooled) parts.push(`骗到 ${fooled} 票 +${fooled}`);
  return parts.join("，");
}
function History({ log, name }: { log: HWRound[]; name: NameOf }) {
  if (!log.length) return <p className="hw-hint">还没有打完的轮次。</p>;
  return (
    <ol className="hw-history">
      {log.map((l, i) => {
        const story = l.kind === "void" ? undefined : l.table[starSlot(l)];
        return (
          <li key={i}>
            {story ? <span className="hw-thumb"><img src={artUrl(story.card)} alt="" /></span> : <span className="hw-thumb empty" />}
            <div>
              <b>第 {i + 1} 轮，{name(l.storyteller)}{l.kind === "party" ? "出题" : "说书"}</b>
              <q>{l.kind === "void" ? "超时作废" : l.clue || "（语音线索）"}</q>
              <small>{l.kind === "void" ? "" : l.kind === "party" ? "得票最多的图" : l.kind === "all" ? "全都猜中" : l.kind === "none" ? "没人猜中" : `${new Set([...l.votes, ...(l.votes2 ?? [])].map((x, j) => (x !== null && l.table[x].owner === l.storyteller ? j % l.votes.length : -1)).filter((x) => x >= 0)).size} 人猜中`}</small>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
