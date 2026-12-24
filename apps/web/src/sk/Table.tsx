/** 骷髅王牌桌：布局、操作和各个阶段的面板。画面在 Deck.tsx，演出在 director.ts，步骤排队在 stage.ts。 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTurnAlert } from "../feel/index.ts";
import { setSoundOn, soundOn } from "../drawing/feel.ts";
import { estimateBid } from "../../../../packages/skull-king/src/bot.ts";
import { CARDS, PIRATES, PIRATE_NAME, PIRATE_SKILL, SUIT_NAME, cardName, resolveTrick, sortHand, type SKView } from "../../../../packages/skull-king/src/index.ts";
import { Deck, Flag } from "./Deck.tsx";
import { makeDirector, mustFollow, type Caption, type Cut } from "./director.ts";
import { Fx, reducedMotion } from "./fx.ts";
import { RULES, SKCard, ScoreTable, Sheet, Tutorial, explain, storage, type Room } from "./parts.tsx";
import { skSound } from "./sfx.ts";
import { useStage } from "./stage.ts";
import "./table.css";

function nameOf(v: SKView, seat: number) {
  return seat === v.players.length ? "灰胡子幽灵" : v.players[seat]?.name ?? "?";
}
/** 量一个元素的内尺寸，变了才更新 */
function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null), [s, set] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const on = () => set((o) => (o.w === el.clientWidth && o.h === el.clientHeight ? o : { w: el.clientWidth, h: el.clientHeight }));
    on(); const ro = new ResizeObserver(on); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, s] as const;
}
/** n 个同样大小的东西放进 w×h：试 1–4 排，取能放最大的那种。ratio 是高比宽，extra 是每个下面另占的高度 */
function pack(n: number, w: number, h: number, ratio: number, gap: number, extra: number, max: number) {
  let best = { size: 0, cols: n };
  for (let rows = 1; rows <= Math.min(4, n); rows++) {
    const cols = Math.ceil(n / rows), size = Math.min(max, (w - gap * (cols - 1)) / cols, ((h - gap * (rows - 1)) / rows - extra) / ratio);
    if (size > best.size + 0.5) best = { size, cols };
  }
  return { size: Math.max(20, Math.floor(best.size)), cols: best.cols };
}
/** 手牌：优先一张不叠，一排放不下就分两排；都不够才叠，至少露出 46% */
function fitHand(n: number, w: number, h: number, max: number) {
  let best = { w: 40, cols: n, gap: 0, score: 0 };
  for (let rows = 1; rows <= 2 && rows <= n; rows++) {
    const cols = Math.ceil(n / rows), gap = 5;
    for (const see of [1, 0.8, 0.62, 0.46]) {
      const cw = Math.min(max, (h / rows - 7) / 1.46, see === 1 ? (w - gap * (cols - 1)) / cols : w / (1 + see * (cols - 1)));
      const g = cols > 1 ? Math.min(gap, (w - cols * cw) / (cols - 1)) : 0, seen = Math.min(1, (cw + g) / cw), score = cw * seen ** 1.2 * (rows > 1 ? 0.85 : 1); // 大不了多少就不分两排
      if (cw > 30 && score > best.score + 0.5) best = { w: cw, cols, gap: g, score };
    }
  }
  return best;
}

/** 电脑左栏：每种特殊牌一句话 */
const PECK: { id: number; name: string; text: string; on?: "kraken" | "whale" | "loot" }[] = [
  { id: 55, name: "骷髅旗", text: "王牌花色，压其他三色" },
  { id: 66, name: "母老虎", text: "当海盗或当逃跑，出牌时选" },
  { id: 56, name: "逃跑", text: "一定输，想少吃就靠它" },
  { id: 70, name: "克拉肯", text: "这一墩整个作废", on: "kraken" },
  { id: 71, name: "白鲸", text: "特殊牌全冲走，只比数字", on: "whale" },
  { id: 72, name: "战利品", text: "和收走它的人结盟", on: "loot" },
];
const YO = ["哟——", "嗬——", "嗬！"];

function RoundEnd({ room, v, host, onSheet }: { room: Room; v: SKView; host: boolean; onSheet: () => void }) {
  const fin = v.phase === "FINISHED", rank = v.players.map((p, i) => ({ ...p, i })).sort((a, b) => b.score - a.score);
  const mine = v.players[v.me].rows.at(-1);
  useEffect(() => {
    if (fin) { skSound("win"); return; }
    const t = setTimeout(() => skSound(mine?.hit === "exact" ? "hit" : "miss"), 260 + v.me * 110 + 260);
    return () => clearTimeout(t);
  }, [fin, v.round]);
  const foot = host ? (
    <button className="sk-btn main wide" disabled={room.pending} onClick={() => room.act(fin ? { type: "REMATCH" } : { type: "NEXT_ROUND" })} data-testid="sk-next">
      {fin ? "再来一局" : `开始第 ${v.round + 2} 轮（每人 ${v.counts[v.round + 1]} 张）`}
    </button>
  ) : <p className="sk-sub">等待船长{fin ? "开新局" : "开始下一轮"}…</p>;
  return (
    <div className="skt-end" data-fin={fin ? "" : undefined} role="dialog" aria-label={fin ? "航行结束" : "本轮结算"}>
      <div className="skt-log-page">
        {fin ? (
          <header className="skt-final">
            <img src="/assets/skullking/fx/victory.webp" alt="" />
            <div><small>航行结束</small><b className="sk-final-name">{v.winners.map((i) => v.players[i].name).join("、")}</b><span>当上了七海船长</span></div>
          </header>
        ) : <header><b>第 {v.round + 1} 轮结算</b><button className="sk-link" onClick={onSheet}>看整局计分表</button></header>}
        <div className={"skt-rows n" + v.players.length}>
          {(fin ? rank : v.players.map((p, i) => ({ ...p, i }))).map((p, k) => {
            const r = p.rows.at(-1)!;
            return (
              <div key={p.i} className={`skt-row ${r.hit}${p.i === v.me ? " me" : ""}`} style={{ ["--k" as string]: k }} data-testid={`sk-round-row-${p.i}`}>
                {fin && <i className="skt-rank">{k + 1}</i>}
                <Flag seat={p.i} />
                <span className="who"><b>{p.name}</b><small>猜 {r.bid} · 吃 {r.won}{r.shot ? (r.shot === "cannon" ? " · 炮弹" : " · 霰弹") : ""}</small></span>
                <span className="stamp">{r.hit === "exact" ? "猜中" : `差 ${Math.abs(r.bid - r.won)}`}</span>
                <span className="pts"><b>{r.total > 0 ? "+" + r.total : r.total}</b><small>总分 {p.score}</small></span>
                {(r.bonusItems.length > 0 || r.bonusPts !== 0) && <span className="why">下注 {r.bidPts >= 0 ? "+" : ""}{r.bidPts}，奖励 {r.bonusPts >= 0 ? "+" : ""}{r.bonusPts}（{r.bonusItems.map((b) => `${b.label}${b.pts >= 0 ? "+" : ""}${b.pts}`).join("、")}{r.hit !== "exact" && r.bonusItems.some((b) => b.label !== "无赖押注") ? (v.settings.scoring === "rascal" && r.hit === "glance" && r.shot !== "cannon" ? "，差 1 拿一半" : "，没猜中不算") : ""}）</span>}
              </div>
            );
          })}
        </div>
        {fin && <details className="skt-more"><summary>每一轮的得分</summary><ScoreTable v={v} /></details>}
        <footer>{foot}</footer>
      </div>
    </div>
  );
}

/** 没发出去的牌：四种花色各一行数字，特殊牌单独列，一眼看完 */
function Undealt({ ids }: { ids: number[] }) {
  if (!ids.length) return <p className="sk-sub">本轮所有牌都发出去了</p>;
  const special = ids.filter((id) => CARDS[id].kind !== "suit");
  return (
    <div className="skt-undealt">
      {(["green", "purple", "yellow", "black"] as const).map((s) => {
        const ns = ids.filter((id) => CARDS[id].suit === s).map((id) => CARDS[id].n!).sort((a, b) => a - b);
        return <div key={s} className={"suit-" + s}><b>{SUIT_NAME[s]}</b><span>{ns.length ? ns.map((n) => <i key={n}>{n}</i>) : "没有剩下"}</span></div>;
      })}
      <div className="special"><b>特殊牌</b><span>{special.length ? [...new Set(special.map((id) => (CARDS[id].kind === "pirate" ? "海盗" : cardName(id))))].map((n) => { const k = special.filter((id) => (CARDS[id].kind === "pirate" ? "海盗" : cardName(id)) === n).length; return <i key={n}>{n}{k > 1 ? ` ×${k}` : ""}</i>; }) : "没有剩下"}</span></div>
    </div>
  );
}

function Ability({ room, v }: { room: Room; v: SKView }) {
  const a = v.ability!, mine = a.seat === v.me, [pick, setPick] = useState<number[]>([]), busy = room.pending, bid = v.players[v.me].bid ?? 0;
  const head = <div className="skt-abhead"><SKCard id={61 + PIRATES.indexOf(a.pirate)} size="md" testid="sk-ab-card" /><p><b>{PIRATE_NAME[a.pirate]}</b>{mine ? "你赢下了这一墩。" : `${nameOf(v, a.seat)} 正在选。`}{PIRATE_SKILL[a.pirate]}</p></div>;
  if (!mine) return <div className="skt-ab">{head}</div>;
  return (
    <div className="skt-ab" data-testid="sk-ability">
      {head}
      {a.pirate === "rosie" && (
        <div className="skt-opts two">
          {v.players.map((p, i) => <button key={i} className="sk-btn" disabled={busy} onClick={() => room.act({ type: "ROSIE", target: i })}><Flag seat={i} />{i === v.me ? "我自己" : p.name}</button>)}
        </div>
      )}
      {a.pirate === "rascal" && (
        <div className="skt-opts">
          {([0, 10, 20] as const).map((b) => <button key={b} className="sk-btn" disabled={busy} onClick={() => room.act({ type: "RASCAL", bet: b })}>{b ? <>押 {b}<small>对 +{b} 错 -{b}</small></> : <>不押<small>稳一点</small></>}</button>)}
        </div>
      )}
      {a.pirate === "juanita" && (
        <>
          <Undealt ids={a.deck ?? []} />
          <button className="sk-btn main wide" disabled={busy} onClick={() => room.act({ type: "JUANITA" })}>看完了</button>
        </>
      )}
      {a.pirate === "harry" && (
        <div className="skt-opts">
          {([-1, 0, 1] as const).map((d) => <button key={d} className="sk-btn" disabled={busy || bid + d < 0 || bid + d > v.cards} onClick={() => room.act({ type: "HARRY", delta: d })}>{d ? `改成 ${bid + d}` : `保持 ${bid}`}<small>{d < 0 ? "少猜一墩" : d ? "多猜一墩" : "不变"}</small></button>)}
        </div>
      )}
      {a.pirate === "bendt" && (
        <>
          <div className="skt-swap">
            {sortHand(v.hand).map((id) => (
              <span key={id} className={a.drawn.includes(id) ? "new" : ""}><SKCard id={id} size="sm" selected={pick.includes(id)} onClick={() => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < a.drawn.length ? [...p, id] : p))} /></span>
            ))}
          </div>
          <button className="sk-btn main wide" disabled={busy || pick.length !== a.drawn.length} onClick={() => room.act({ type: "BENDT", discard: pick })}>{pick.length === a.drawn.length ? `弃掉这 ${pick.length} 张` : `点 ${a.drawn.length} 张要弃的牌（已选 ${pick.length}）`}</button>
        </>
      )}
    </div>
  );
}

export function Table({ room, v: latest }: { room: Room; v: SKView }) {
  const s = room.snapshot!, host = s.hostId === s.mySeat;
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), fx = useRef<Fx | null>(null);
  const [caption, setCaption] = useState<Caption>(null), [cut, setCut] = useState<Cut>(null), [yo, setYo] = useState(-1);
  const names = useRef(latest); names.current = latest;
  const dir = useMemo(() => makeDirector(() => root.current, () => fx.current, { caption: setCaption, cut: setCut, yo: setYo, name: (i) => nameOf(names.current, i), me: () => names.current.me }), []);
  useLayoutEffect(() => {
    fx.current = new Fx(canvas.current!);
    const on = () => fx.current?.size(), ro = new ResizeObserver(on); ro.observe(canvas.current!);
    return () => { ro.disconnect(); fx.current?.clear(); fx.current = null; };
  }, []);
  const { view: v, playing } = useStage(latest, dir);
  // 演完才更新日志，不提前说出结果
  const seen = useRef(latest.log); if (!playing) seen.current = v.log;
  const log = seen.current;

  const [sel, setSel] = useState<number | null>(null), [tig, setTig] = useState(false), [leaving, setLeaving] = useState<number | null>(null);
  const [sheet, setSheet] = useState<"" | "score" | "rules" | "log">(""), [bid, setBid] = useState<number | null>(null), [peek, setPeek] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const [tut, setTut] = useState(() => storage.get("sk:tut") !== "1"), [sound, setSound] = useState(soundOn), [afk, setAfk] = useState<number | null>(null);
  const me = v.players[v.me], myTurn = v.phase === "PLAY" && v.turn === v.me && !playing, bidding = v.phase === "BID" && !me.bidDone && !playing;
  useTurnAlert(myTurn || bidding || (v.phase === "ABILITY" && v.ability?.seat === v.me && !playing));

  // ---------- 排版：量牌桌，决定用哪种布局、每张牌多大 ----------
  const [area, box] = useSize<HTMLDivElement>(), [felt, fb] = useSize<HTMLElement>();
  const low = box.h > 0 && box.h < 500 && box.w > box.h, side = box.w >= 1280 && box.h >= 620, wide = !low && box.w > box.h, compact = low || box.w < 600;
  const hand = sortHand(v.hand), handW = side ? box.w - 620 : low ? box.w - 350 : Math.min(box.w - 16, 1080);
  const handH = low ? box.h * 0.36 : Math.min(wide ? 230 : 262, box.h * (wide ? 0.25 : box.h < 720 ? 0.23 : 0.27));
  const hf = fitHand(Math.max(1, hand.length), handW, handH, low ? 92 : wide ? 148 : box.w > 600 ? 150 : hand.length <= 3 ? 124 : 104);
  const pad = low ? 0.05 : 0.065, long = fb.w / Math.max(1, fb.h) > 1.75;
  const frame = { w: Math.min(fb.w, fb.h * (long ? 3.1 : 1.5)), h: fb.h }, inner = { w: frame.w * (1 - pad * (long ? 1.3 : 2.1)), h: frame.h * (low ? 0.86 : 0.85) - (low ? 32 : wide || box.w > 600 ? 74 : 62) };
  const slots = v.phase === "PLAY" || v.phase === "ABILITY" ? v.order : [];
  const sp = pack(Math.max(1, slots.length), inner.w, inner.h, 1.46, low ? 8 : 10, low ? 15 : 21, wide ? 176 : box.w > 600 ? 200 : 150);
  const cp = pack(v.cards + 1, inner.w - 8, Math.max(48, inner.h - (low ? 78 : 116)), 1, low ? 5 : 9, 0, 92);

  // ---------- 现在谁最大 ----------
  const lead = v.trick.length ? resolveTrick(v.trick) : null, best = lead?.winCard ?? null;
  const crown = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const c = crown.current, el = best !== null ? root.current?.querySelector<HTMLElement>(`.skt-slot[data-id="${best}"]`) : null, f = c?.parentElement;
    if (!c || !f) return;
    if (!el) { c.style.opacity = "0"; return; }
    const x = el.offsetLeft + el.offsetWidth * 0.66, y = el.offsetTop; // 偏右，不挡左上角的数字
    if (c.style.opacity !== "1") c.style.transition = "none"; else c.style.transition = "";
    c.style.transform = `translate(${x}px, ${y}px) scale(${Math.min(1, el.offsetWidth / 76)})`; void c.offsetWidth; c.style.transition = ""; c.style.opacity = "1";
  });
  useEffect(() => { if (best === null || v.trick.length < 2) return; const t = setTimeout(() => dir.chip(), 430); return () => clearTimeout(t); }, [best]);
  const beats = (id: number) => CARDS[id].kind === "tigress" ? resolveTrick([...v.trick, { seat: v.me, id, as: "pirate" }]).winner === v.me : resolveTrick([...v.trick, { seat: v.me, id }]).winner === v.me;

  // ---------- 出牌：点两下、点「打出」、往上甩、拖到桌上，都行 ----------
  useEffect(() => { if (sel !== null && !v.hand.includes(sel)) setSel(null); if (leaving !== null && !v.hand.includes(leaving)) setLeaving(null); }, [v.hand]);
  useEffect(() => { if (v.phase === "BID") { setBid(null); setSel(null); } }, [v.round, v.phase === "BID"]);
  /** 同一句提示连着点两次也要再弹一次 */
  const warn = (m: string) => { room.setError(""); setTimeout(() => room.setError(m)); };
  const settle = (id: number) => { const el = root.current?.querySelector<HTMLElement>(`[data-testid="sk-hand"] [data-testid="sk-card-${id}"]`); if (el?.style.transform) { const t = el.style.transform; el.style.transform = ""; el.style.zIndex = ""; if (!reducedMotion()) el.animate([{ transform: t, zIndex: 30 }, { transform: "none", zIndex: 30 }], { duration: 280, easing: "cubic-bezier(.2,1.3,.4,1)" }); } };
  const play = async (id: number, as?: "pirate" | "escape") => {
    if (room.pending || !myTurn) return settle(id);
    if (!v.legal.includes(id)) { settle(id); return warn(mustFollow(v.lead!)); }
    if (CARDS[id].kind === "tigress" && !as) { setSel(id); return setTig(true); }
    setTig(false); setLeaving(id); skSound("pick");
    await room.act({ type: "PLAY", id, ...(as ? { as } : {}) });
    // 服务器没收下（断线、轮次变了）：牌回到手里
    setTimeout(() => { if (names.current.hand.includes(id)) { setLeaving(null); settle(id); } }, 60);
  };
  const live = useRef({ play, myTurn }); live.current = { play, myTurn };
  const dragged = useRef(0);
  const onHandDown = (e: React.PointerEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("button.sk-card"), id = Number(el?.dataset.testid?.replace("sk-card-", ""));
    if (!el || !Number.isFinite(id) || e.button > 0) return;
    const x0 = e.clientX, y0 = e.clientY, pid = e.pointerId; let on = false, lx = x0, tilt = 0;
    const top = root.current!.querySelector('[data-testid="sk-hand"]')!.getBoundingClientRect().top;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!on) { if (Math.hypot(dx, dy) < 9) return; on = true; el.classList.add("held"); setSel(id); skSound("pick"); }
      tilt += (Math.max(-14, Math.min(14, (ev.clientX - lx) * 1.3)) - tilt) * 0.25; lx = ev.clientX;
      el.style.zIndex = "40"; el.style.transform = `translate(${dx}px, ${dy - 12}px) scale(1.12) rotate(${tilt.toFixed(1)}deg)`;
      root.current?.toggleAttribute("data-over", live.current.myTurn && ev.clientY < top - 14);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pid) return;
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      root.current?.removeAttribute("data-over"); el.classList.remove("held");
      if (!on) return;
      dragged.current = Date.now();
      const out = ev.type !== "pointercancel" && (ev.clientY < top - 14 || ev.clientY - y0 < -60);
      if (out && live.current.myTurn) void live.current.play(id); else { if (out) warn("还没轮到你，先等等"); settle(id); }
    };
    addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
  };
  const tap = (id: number) => { if (Date.now() - dragged.current < 350) return; if (sel === id && myTurn) return void play(id); if (myTurn && !v.legal.includes(id)) warn(mustFollow(v.lead!)); skSound("pick"); setSel(id); };

  // ---------- 挂机处理：点别人的牌子 ----------
  const seatInfo = (i: number) => s.players[i];
  const canAfk = (i: number) => latest.phase !== "FINISHED" && i !== v.me && i < v.players.length && !!seatInfo(i) && !seatInfo(i)!.bot;
  const vote = s.vote ?? null;

  const need = (me.bid ?? 0) - me.won, left = v.cards - v.tricks.length, inPlay = v.phase === "PLAY" || v.phase === "ABILITY";
  const goal = !inPlay || !hand.length && !v.trick.length ? null
    : need > 0 ? { kind: need > left ? "bad" : "need", text: need > left ? `还差 ${need} 墩，但只剩 ${left} 墩了` : `还要再吃 ${need} 墩（剩 ${left} 墩）` }
    : need === 0 ? { kind: "ok", text: left ? "已经够了，后面别再赢" : "正好猜中" } : { kind: "bad", text: `多吃了 ${-need} 墩，这轮猜错了` };
  const status = v.phase === "BID" ? (me.bidDone ? `等其他人下注（${v.players.filter((p) => p.bidDone).length}/${v.players.length}）` : "看看手牌，猜这轮能吃几墩")
    : v.phase === "SHOT" ? (me.shotDone ? "等其他人选炮弹…" : "选霰弹还是炮弹")
    : v.phase === "ABILITY" ? (v.ability?.seat === v.me ? "" : "海盗技能发动中")
    : v.phase === "PLAY" ? (myTurn ? (v.lead ? `该你出牌 · 这墩要跟${SUIT_NAME[v.lead]}` : v.trick.length ? "该你出牌 · 想出什么都行" : "该你先出牌") : v.turn < 0 ? `第 ${v.tricks.length + 1} 墩` : v.turn === v.me ? "马上轮到你" : `等 ${nameOf(v, v.turn)} 出牌…`) : "";
  const end = (v.phase === "ROUND_END" || v.phase === "FINISHED") && !playing, dawn = v.phase === "FINISHED" && !playing;
  useEffect(() => { if (dawn && !reducedMotion()) { fx.current?.confetti(); const t = setTimeout(() => fx.current?.confetti(60), 1600); return () => clearTimeout(t); } }, [dawn]);
  const verdict = sel === null ? "" : CARDS[sel].kind === "tigress" ? "可以当海盗，也可以当逃跑" : !myTurn ? "" : !v.legal.includes(sel) ? `要先跟${SUIT_NAME[v.lead!]}` : beats(sel) ? "现在最大" : "压不过桌上的";
  const others = [...Array.from({ length: v.players.length - 1 }, (_, k) => (v.me + 1 + k) % v.players.length), ...(v.ghost ? [v.players.length] : [])];

  const plaque = (i: number) => {
    const p = i < v.players.length ? v.players[i] : null, mine = i === v.me, info = p ? seatInfo(i) : null, turn = v.phase === "PLAY" && v.turn === i, hidden = v.phase === "BID" && !mine;
    const st = !p || p.bid === null || !inPlay ? "" : p.won === p.bid ? " ok" : p.won > p.bid ? " over" : "", backs = p ? p.handCount : v.ghost!.handCount;
    return (
      <div key={i} data-seat={i} data-testid={`sk-seat-${i}`} onClick={canAfk(i) ? () => setAfk(i) : undefined}
        className={`skt-seat${mine ? " me" : ""}${turn ? " turn" : ""}${canAfk(i) ? " tappable" : ""}${vote?.target === i ? " voted" : ""}${st}`}>
        <Flag seat={i} ghost={!p} />
        <span className="who">
          <b>{!p ? "灰胡子" : mine ? "你" : p.name}</b>
          <small>{p ? `${p.score} 分` : "幽灵"}{i === v.dealer && p ? " · 庄" : ""}{!mine && backs > 0 ? <em> · 剩{backs}张</em> : null}</small>
          {info?.bot && !p!.name.startsWith("🤖") && <span className="sk-tag-bot">托管</span>}
          {info && !info.bot && !info.connected && <span className="sk-tag-off">离线</span>}
        </span>
        {!p ? <span className="skt-tally"><b>{v.ghost!.won}</b><small>墩</small></span>
          : hidden || p.bid === null ? <span className={"skt-tally wait" + (p.bidDone ? " done" : "")}><small>{p.bidDone ? "已下注" : mine ? "没下注" : "在想"}</small></span>
          : <span className="skt-tally" title={`猜 ${p.bid} 墩，吃了 ${p.won} 墩`}><b key={p.won}>{p.won}</b><i>/</i><span className="skt-bid"><img src={`/assets/skullking/ui/bid-${p.bid}.webp`} alt={`猜 ${p.bid}`} /></span>{p.shot === "cannon" && <small className="gun">炮</small>}</span>}
      </div>
    );
  };

  return (
    <div className={`sk-table skt${low ? " low" : ""}${wide ? " wide" : ""}${side ? " side" : ""}`} ref={area}>
      <Deck w={box.w} h={box.h} dawn={dawn} />
      <div className="skt-shake" ref={root}>
        {compact && menu && <div className="skt-away" onClick={() => setMenu(false)} />}
        <header className="skt-top">
          <div className="sk-round">第 <b>{v.round + 1}</b>/{v.rounds} 轮{box.w >= 430 && !low ? ` · 每人 ${v.cards} 张` : ""}</div>
          <div className="sk-top-btns">
            {!side && <button className="sk-icon-btn" onClick={() => setSheet("score")} data-testid="sk-open-score">计分</button>}
            {!side && <button className="sk-icon-btn" onClick={() => setSheet("log")}>日志</button>}
            {compact && <button className="sk-icon-btn" aria-expanded={menu} onClick={() => setMenu(!menu)} data-testid="sk-menu">菜单</button>}
            <div className={"skt-menu" + (compact ? " pop" : "")} hidden={compact && !menu} onClick={() => setMenu(false)}>
              <button className="sk-icon-btn" onClick={() => setTut(true)}>教学</button>
              <button className="sk-icon-btn" onClick={() => setSheet("rules")}>规则</button>
              <button className="sk-icon-btn" aria-pressed={sound} onClick={() => { setSoundOn(!sound); setSound(!sound); }}>{sound ? "声音开" : "声音关"}</button>
              <span className="skt-room" />
            </div>
          </div>
        </header>
        {vote && (
          <div className={`sk-vote${vote.target === v.me ? " me" : ""}`} data-testid="sk-vote">
            {vote.target === v.me ? (
              <>
                <span>大家觉得你可能挂机了，{vote.votes}/{vote.need} 人同意让人机接替你</span>
                <button className="sk-btn main" disabled={room.pending} onClick={() => room.act({ type: "VOTE_NO" })} data-testid="sk-vote-here">我还在！</button>
              </>
            ) : (
              <>
                <span>
                  {vote.by === v.me ? "你" : v.players[vote.by]?.name}发起投票：让人机接替 <b>{v.players[vote.target]?.name}</b>（{vote.votes}/{vote.need}）
                </span>
                {vote.by === v.me ? (
                  <button className="sk-btn" disabled={room.pending} onClick={() => room.act({ type: "VOTE_NO" })}>撤回</button>
                ) : vote.mine ? (
                  <button className="sk-btn" disabled={room.pending} onClick={() => room.act({ type: "VOTE_NO" })}>改为不同意</button>
                ) : (
                  <button className="sk-btn main" disabled={room.pending} onClick={() => room.act({ type: "VOTE_KICK", seat: vote.target })} data-testid="sk-vote-yes">同意</button>
                )}
              </>
            )}
          </div>
        )}
        {afk !== null && canAfk(afk) && (
          <Sheet title={`${v.players[afk].name} 好像挂机了？`} onClose={() => setAfk(null)}>
            <p className="sk-afk-tip">
              让人机接替后，人机会替他把这局打完，他会被移出本局（下一局可以重新加入）。
              {!seatInfo(afk)!.connected && " 他现在已经离线。"}
            </p>
            {host ? (
              <button className="sk-btn main wide" disabled={room.pending} data-testid="sk-takeover" onClick={() => { void room.act({ type: "TAKEOVER", seat: afk }); setAfk(null); }}>
                让人机接替他
              </button>
            ) : vote && vote.target !== afk ? (
              <p className="sk-afk-tip">已经有一个投票在进行，等它结束再发起。</p>
            ) : (
              <button className="sk-btn main wide" disabled={room.pending || (vote?.target === afk && vote.mine)} data-testid="sk-vote-start" onClick={() => { void room.act({ type: "VOTE_KICK", seat: afk }); setAfk(null); }}>
                {vote?.target === afk ? (vote.mine ? "你已同意" : "同意投票") : "发起投票让人机接替"}（需要 {Math.max(1, Math.floor((s.players.filter((x, j) => !x.bot && j !== afk).length) / 2) + 1)} 票）
              </button>
            )}
            <button className="sk-btn wide" onClick={() => setAfk(null)}>算了</button>
          </Sheet>
        )}
        {side && (
          <aside className="skt-aside left">
            <h3>谁压谁</h3>
            <img src="/assets/skullking/ui/hierarchy.webp" alt="海盗压美人鱼，美人鱼压骷髅王，骷髅王压海盗" />
            <ul>
              {PECK.filter((r) => !r.on || v.settings[r.on]).map((r) => <li key={r.id}><SKCard id={r.id} size="sm" testid="sk-peck" /><span><b>{r.name}</b>{r.text}</span></li>)}
            </ul>
            {sel !== null ? <div className="skt-info"><SKCard id={sel} size="lg" testid="sk-info-card" /><p><b>{cardName(sel)}</b>{explain(sel)}</p></div> : <p className="skt-tip">点一张手牌，这里会告诉你它能压谁</p>}
          </aside>
        )}
        {side && (
          <aside className="skt-aside right" data-testid="sk-open-score">
            <h3>计分表</h3><ScoreTable v={v} />
            <h3>航海日志</h3><ol className="sk-log">{[...log].reverse().slice(0, 14).map((e, k) => <li key={log.length - k}>{e.t}</li>)}</ol>
          </aside>
        )}
        <div className={`skt-seats n${others.length}${box.w / others.length < (side ? 500 : 230) && !low ? " stack" : ""}`}>{others.map(plaque)}</div>
        <main className="skt-felt" ref={felt} onClick={() => playing && dir.skip()}>
          <div className={"skt-frame " + (long ? "long" : "")} style={{ width: frame.w, height: frame.h }}>
            {inPlay && !(v.phase === "ABILITY" && !playing) && <div className={`skt-lead${v.lead ? " suit-" + v.lead : ""}`}>第 {v.tricks.length + 1} 墩{v.lead ? ` · 要跟${SUIT_NAME[v.lead]}` : v.trick.length ? " · 不用跟色" : ""}</div>}
            {inPlay && !(v.phase === "ABILITY" && !playing) && (
              <div className="skt-slots" style={{ ["--w" as string]: sp.size + "px", ["--h" as string]: Math.round(sp.size * 1.46) + "px", gridTemplateColumns: `repeat(${sp.cols}, ${sp.size}px)` }}>
                {slots.map((seat, k) => {
                  const p = v.trick.find((t) => t.seat === seat), turn = v.turn === seat;
                  return (
                    <div key={seat} data-id={p?.id} className={`skt-slot${p ? " full" : ""}${turn ? " turn" : ""}${p && best === p.id ? " best" : ""}`} style={{ ["--r" as string]: `${((seat * 53 + k * 29) % 7) - 3}deg` }}>
                      <span className="skt-place">{p ? <span className="skt-lay"><SKCard id={p.id} as={p.as} size="md" onClick={() => (playing ? dir.skip() : setPeek(p.id))} /></span> : <i>{k + 1}</i>}</span>
                      <small><Flag seat={seat} ghost={seat === v.players.length} />{seat === v.me ? "你" : nameOf(v, seat)}</small>
                    </div>
                  );
                })}
                <div className="skt-crown" ref={crown} aria-hidden="true"><svg viewBox="0 0 40 26"><path d="M3 22 1 6l9 7L20 1l10 12 9-7-2 16Z" /></svg><span>最大</span></div>
              </div>
            )}
            {bidding && (
              <div className="skt-panel bid" data-testid="sk-bid-panel">
                <div className="sk-hint">这一轮你能吃几墩？</div>
                {!low && <div className="sk-suggest">按这手牌大概能吃 {estimateBid(v.hand, v.players.length)} 墩，仅供参考</div>}
                <div className="skt-coins" style={{ gridTemplateColumns: `repeat(${cp.cols}, ${cp.size}px)` }}>
                  {Array.from({ length: v.cards + 1 }, (_, k) => (
                    <button key={k} className={`sk-bid-btn${bid === k ? " on" : ""}`} style={{ ["--i" as string]: k, width: cp.size, height: cp.size }} data-testid={`sk-bid-${k}`} aria-label={`${k} 墩`}
                      onClick={() => { if (bid === k && !room.pending) { skSound("chip", 2); void room.act({ type: "BID", bid: k }); return; } skSound("coin", k); setBid(k); }}>
                      <img src={`/assets/skullking/ui/bid-${k}.webp`} alt="" draggable={false} />
                    </button>
                  ))}
                </div>
                <button className="sk-btn main" disabled={bid === null || room.pending} onClick={() => { if (bid === null) return; skSound("chip", 2); void room.act({ type: "BID", bid }); }} data-testid="sk-bid-go">{bid === null ? "先选个数" : `就猜 ${bid} 墩`}</button>
              </div>
            )}
            {v.phase === "BID" && me.bidDone && <div className="skt-panel wait"><img src={`/assets/skullking/ui/bid-${me.bid}.webp`} alt="" /><p>你猜了 <b>{me.bid}</b> 墩，等大家一起亮出</p></div>}
            {v.phase === "SHOT" && !me.shotDone && !playing && (
              <div className="skt-panel" data-testid="sk-shot-panel">
                <div className="sk-hint">这一轮装什么弹？</div>
                <div className="sk-choices">
                  <button className="sk-btn" onClick={() => room.act({ type: "SHOT", shot: "grape" })}>霰弹<small>猜中 {10 * v.cards}，差 1 得一半</small></button>
                  <button className="sk-btn" onClick={() => room.act({ type: "SHOT", shot: "cannon" })}>炮弹<small>猜中 {15 * v.cards}，差 1 就 0</small></button>
                </div>
              </div>
            )}
            {v.phase === "SHOT" && me.shotDone && !playing && <div className="skt-panel wait"><p>已经装好弹，等大家一起亮出</p></div>}
            {v.phase === "ABILITY" && v.ability && !playing && <div className="skt-panel ab"><Ability room={room} v={v} /></div>}
            {yo >= 0 && (
              <div className="skt-yo" data-testid="sk-bid-reveal" onClick={() => dir.skip()}>
                <b key={yo} data-three={yo === 2 ? "" : undefined}>{YO[yo]}</b><i key={"l" + yo} className="l" /><i key={"r" + yo} className="r" />
              </div>
            )}
          </div>
          <div className={`skt-status${caption ? " cap " + (caption.tone ?? "") : ""}${myTurn || bidding ? " mine" : ""}`} data-testid={caption ? "sk-trick-banner" : "sk-status"}>{caption?.text ?? status}</div>
        </main>
        <footer className={`skt-dock${myTurn ? " active" : ""}`}>
          <div className="skt-bar">
            {plaque(v.me)}
            {sel !== null && inPlay ? (
              <div className="skt-pick">
                <span><b>{CARDS[sel].kind === "pirate" ? PIRATE_NAME[CARDS[sel].pirate!].split("·")[0] : cardName(sel)}</b>{verdict && <em className={verdict.includes("最大") || verdict.includes("可以") ? "win" : "lose"}>{verdict}</em>}{!side && !verdict && <small>{explain(sel)}</small>}</span>
                {!side && <button className="sk-icon-btn" aria-label="这张牌的说明" onClick={() => setPeek(sel)}>{box.w < 430 ? "？" : "说明"}</button>}
                {myTurn && <button className={"sk-btn main tap" + (!room.pending ? " feel-can-act" : "")} disabled={room.pending || !v.legal.includes(sel)} onClick={() => play(sel)} data-testid="sk-play">{room.pending ? "提交中…" : "打出"}</button>}
              </div>
            ) : goal ? <div className={`sk-goal ${goal.kind}`} data-testid="sk-goal">{goal.text}</div> : <div className="sk-goal">{v.phase === "BID" ? "正好猜中才得分" : ""}</div>}
          </div>
          <div className="skt-hand" data-testid="sk-hand" onPointerDown={onHandDown} style={{ ["--w" as string]: hf.w + "px", ["--h" as string]: Math.round(hf.w * 1.46) + "px", ["--gap" as string]: hf.gap + "px", ["--lap" as string]: hf.gap < -2 ? 1 : 0 }}>
            {Array.from({ length: Math.ceil(hand.length / hf.cols) }, (_, r) => (
              <div key={r} className={"skt-hrow" + (hf.gap < 0 ? " lap" : "")}>
                {hand.slice(r * hf.cols, (r + 1) * hf.cols).map((id) => {
                  const ok = v.legal.includes(id);
                  return <span key={id} className={`skt-h${sel === id ? " sel" : ""}${leaving === id ? " leaving" : ""}${myTurn && ok ? " can" : ""}${myTurn && ok && v.trick.length && beats(id) ? " wins" : ""}`}><SKCard id={id} size="lg" selected={sel === id} dim={myTurn && !ok} onClick={() => tap(id)} /></span>;
                })}
              </div>
            ))}
            {hand.length === 0 && inPlay && <span className="sk-sub small">手牌已出完</span>}
          </div>
        </footer>
        {cut && (
          <div className={"skt-cut " + cut.kind} aria-hidden="true">
            <div className="band"><i /></div>
            <p><b>{cut.title}</b><span>+{cut.pts}</span></p>
          </div>
        )}
        <canvas ref={canvas} className="skt-fx" aria-hidden="true" />
      </div>
      {end && <RoundEnd room={room} v={v} host={host} onSheet={() => setSheet("score")} />}
      {tig && (
        <Sheet title="母老虎当什么？" onClose={() => { setTig(false); if (sel !== null) settle(sel); }}>
          <div className="sk-choices">
            <button className="sk-btn main" onClick={() => sel !== null && play(sel, "pirate")} data-testid="sk-tig-pirate">当海盗<small>大过数字牌，同墩先出赢</small></button>
            <button className="sk-btn" onClick={() => sel !== null && play(sel, "escape")} data-testid="sk-tig-escape">当逃跑<small>一定不赢</small></button>
          </div>
        </Sheet>
      )}
      {tut && <Tutorial onClose={() => { storage.set("sk:tut", "1"); setTut(false); }} />}
      {peek !== null && <Sheet title={cardName(peek)} onClose={() => setPeek(null)}><div className="sk-peek-big"><SKCard id={peek} size="lg" /><p>{explain(peek)}</p></div></Sheet>}
      {sheet === "score" && <Sheet title="计分表" onClose={() => setSheet("")}><ScoreTable v={v} /></Sheet>}
      {sheet === "rules" && <Sheet title="骷髅王 · 规则" onClose={() => setSheet("")}>{RULES}</Sheet>}
      {sheet === "log" && <Sheet title="航海日志" onClose={() => setSheet("")}><ol className="sk-log">{[...log].reverse().map((e, k) => <li key={k}>{e.t}</li>)}</ol></Sheet>}
    </div>
  );
}
