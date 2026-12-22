import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  COLORS, DARK_COLORS, KIND_NAME, MERCY_LIMIT, isWild,
  type Card, type Color, type UNEvent, type UNView,
} from "../../../../packages/uno/src/index.ts";
import type { UNClientCommand, UNRoomSnapshot } from "../../../../packages/shared/src/un-protocol.ts";
import { setSoundOn, soundOn } from "../drawing/feel.ts";
import { toast, useTurnAlert } from "../feel/index.ts";
import { CardFace, COLOR_CN, ColorRow, FlipSideCtx, Modal, SYMBOL, cardText } from "./cards.tsx";
import { Director, HAMMER, pileTilt } from "./director.ts";
import { layoutTable } from "./layout.ts";
import { Scene } from "./Scene.tsx";
import { unSound } from "./sfx.ts";
import { RulesModal } from "./Rules.tsx";
import { useStaged } from "./staged.ts";
import type { useUNRoom } from "./un-net.ts";
import "./table.css";

type Net = ReturnType<typeof useUNRoom>;
type Body = UNClientCommand extends infer C ? (C extends unknown ? Omit<C, "version"> : never) : never;

/** 一局结束：先停在牌桌上让大家看清最后一张牌，再弹结算（用户在卡波里明确要求） */
const REVEAL_MS = 2600;

function eventText(e: UNEvent, name: (i: number) => string): string {
  switch (e.t) {
    case "play": return `${name(e.by)}${e.jump ? " 抢出" : " 出了"}「${cardText(e.card)}」${isWild(e.card.k) ? `，指定${COLOR_CN[e.color]}` : ""}`;
    case "draw": return e.why === "turn" ? `${name(e.by)} 摸了 ${e.n} 张` : e.why === "uno" ? `${name(e.by)} 没喊 UNO，罚摸 ${e.n} 张` : e.why === "roulette" ? `${name(e.by)} 翻了 ${e.n} 张` : `${name(e.by)} 罚摸 ${e.n} 张`;
    case "pass": return `${name(e.by)} 过`;
    case "skip": return e.all ? `${name(e.by)} 跳过所有人，再出一张` : `${name(e.by)} 被跳过`;
    case "reverse": return `方向反转：${e.dir === 1 ? "顺时针" : "逆时针"}`;
    case "challenge": return `${name(e.by)} 质疑 ${name(e.target)}：${e.ok ? "成功！" : "失败"}`;
    case "uno": return `${name(e.by)}：UNO！`;
    case "catch": return `${name(e.by)} 抓到 ${name(e.target)} 没喊 UNO`;
    case "swap": return `${name(e.by)} 和 ${name(e.target)} 换了手牌`;
    case "rotate": return `所有人把手牌传给下一位`;
    case "discardAll": return `${name(e.by)} 弃掉 ${e.n} 张${COLOR_CN[e.color]}`;
    case "out": return `${name(e.by)} 手牌满 ${MERCY_LIMIT} 张，出局`;
    case "finish": return `${name(e.by)} 出完了，第 ${e.place} 名！`;
    case "roulette": return `${name(e.by)} 选${COLOR_CN[e.color]}，翻了 ${e.n} 张才翻到`;
    case "shuffle": return "牌堆用完，弃牌堆洗回去了";
    case "round": return `第 ${e.round} 局开始`;
    case "flip": return `${name(e.by)} 打出翻转：所有牌翻到${e.side === "dark" ? "暗面" : "亮面"}！`;
  }
}

/** 系统设置了减少动态时没有演出，声音在这里单独响 */
function usePlainSounds(v: UNView, on: boolean) {
  const last = useRef(v.log.at(-1)?.seq ?? 0);
  useEffect(() => {
    const fresh = v.log.filter((e) => e.seq > last.current);
    if (!fresh.length) return;
    last.current = fresh.at(-1)!.seq;
    if (!on) return;
    const has = (t: UNEvent["t"]) => fresh.some((x) => x.t === t);
    const play = fresh.find((e) => e.t === "play");
    unSound(has("catch") ? "caught" : has("uno") ? "uno" : has("out") ? "penalty" : has("finish") ? "win" : has("reverse") ? "reverse" : has("flip") || has("shuffle") ? "shuffle"
      : play && play.t === "play" ? (isWild(play.card.k) ? "wild" : has("skip") ? "skip" : "play") : fresh.some((x) => x.t === "draw" && x.n > 1) ? "drawMany" : "draw");
  }, [v.log, on]);
}

const suits = [...COLORS, ...DARK_COLORS];
/** 手牌排序：按颜色、再按点数；万能放最后 */
const order = (c: Card) => (c.c ? suits.indexOf(c.c) % 4 : 4) * 100 + (c.k === "n" ? c.v : 20 + Object.keys(KIND_NAME).indexOf(c.k));

export function Table({ net, snap, onEnd }: { net: Net; snap: UNRoomSnapshot; onEnd: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const still = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const actor = useRef<Director | null>(null);
  actor.current ??= new Director(() => root.current, still);
  const live = snap.view!;
  const shown = useStaged(snap, actor);
  const v = shown.view ?? live;
  const me = snap.seats.indexOf(snap.mySeat ?? "");
  actor.current.me = me;
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  const name = (i: number) => (i === me ? "你" : v.players[i]?.name ?? "?");
  const ended = v.phase === "ROUND_END" || v.phase === "FINISHED";
  const mine = v.players[me];
  const myPlace = mine?.place ?? null;
  // 画面还在演上一步时不让操作，避免按旧画面出牌
  const myTurn = v.turn === me && v.phase === "PLAY" && live.turn === me && live.phase === "PLAY";
  const [busy, setBusy] = useState(false);
  const [wildFor, setWildFor] = useState<Card | null>(null);
  const [sevenFor, setSevenFor] = useState<Card | null>(null);
  const [sound, setSound] = useState(soundOn());
  const [rulesOpen, setRulesOpen] = useState(false);
  const [afk, setAfk] = useState<number | null>(null);
  const afkTrigger = useRef<HTMLElement | null>(null);
  const afkConfirmed = useRef(false);
  const rulesButton = useRef<HTMLButtonElement>(null);
  const openAfk = (seat: number, trigger: HTMLElement) => {
    afkTrigger.current = trigger;
    afkConfirmed.current = false;
    setAfk(seat);
  };
  const seatPlayer = (i: number) => snap.players.find((x) => x.playerId === snap.seats[i]);
  const canAfk = (i: number) => live.phase !== "FINISHED" && i !== me && !!seatPlayer(i) && !seatPlayer(i)!.bot;
  const vote = snap.vote ?? null;
  useTurnAlert(myTurn, { sound: false });
  usePlainSounds(v, still);
  useEffect(() => { if (myTurn) unSound("turn"); }, [myTurn]);
  // 被抓的提示：自己一定要看到
  const caught = v.log.findLast((e) => e.t === "catch" && e.target === me)?.seq ?? 0;
  const caughtSeen = useRef(caught);
  useEffect(() => {
    if (caught > caughtSeen.current) toast("你没喊 UNO，被抓了！罚摸 2 张", "warn", 2400);
    caughtSeen.current = caught;
  }, [caught]);

  // 一局结束先停一下再弹结算
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (!ended) return;
    const winner = v.results.at(-1)?.winner ?? 0;
    if (winner === me) unSound("win");
    actor.current?.cheer(winner);
    const t = setTimeout(() => end.current(), REVEAL_MS);
    return () => clearTimeout(t);
  }, [ended, v.round]);

  const send = async (c: Body) => {
    if (busy) return;
    setBusy(true);
    const err = await net.send({ ...c, version: snap.version } as UNClientCommand);
    setBusy(false);
    if (err) toast(err, "warn", 2200);
  };
  const sevenZeroOn = v.rules.mode === "mercy" || v.rules.sevenZero;
  const myCount = v.hand.length;
  // 出牌即时反馈：点下去牌马上飞向弃牌堆、从手里消失，不等服务器回来；失败再放回
  const [ghost, setGhost] = useState<number | null>(null);
  useEffect(() => { if (ghost !== null && !v.hand.some((c) => c.id === ghost)) setGhost(null); }, [v.hand, ghost]);
  // 出牌锁：用 ref 而不是 state，快速连点时第二下能立刻看到「正在出」，不会再播飞牌动画、也不会再发一次
  const playing = useRef(false);
  const playCard = (c: Card, color?: Color, target?: number) => {
    if (playing.current || busy) return;
    playing.current = true;
    const uno = myCount === 2 && live.players[me]?.uno;
    const el = root.current?.querySelector<HTMLElement>(`[data-cid="${c.id}"] .un-card`);
    if (el) actor.current!.launch(c, el, v);
    setGhost(c.id);
    void (async () => {
      setBusy(true);
      let err: string | null = "网络不稳，请再点一次";
      try { err = await net.send({ type: "PLAY", id: c.id, color, target, uno: uno || undefined, version: snap.version } as UNClientCommand); }
      finally { setBusy(false); playing.current = false; }
      if (err) { setGhost(null); actor.current!.recall(); toast(err, "warn", 2200); }
    })();
  };
  const pickCard = (c: Card, el?: Element | null) => {
    if (!live.playable.includes(c.id)) {
      actor.current!.deny(el ?? null);
      if (myTurn) toast(v.drawnId !== null ? "摸牌后只能出刚摸到的那张，或者留着不出" : v.drawColor ? `要先摸到${COLOR_CN[v.color]}为止` : v.pending > 0 ? `要接 +${v.pending} 只能出罚牌，不然点「摸 ${v.pending} 张」` : `要出${COLOR_CN[v.color]}，或者和桌面同数字 / 同符号`, "info", 1800);
      return;
    }
    if (isWild(c.k)) return setWildFor(c);
    if (sevenZeroOn && c.k === "n" && c.v === 7 && myCount > 1) return setSevenFor(c);
    playCard(c);
  };

  const hand = useMemo(() => [...v.hand].filter((c) => c.id !== ghost).sort((a, b) => order(a) - order(b)), [v.hand, ghost]);

  /* ---------- 排布 ---------- */
  const n = v.players.length;
  // 座位固定：从我的左手边起顺时针坐一圈，出牌方向看桌上的箭头
  const others = Array.from({ length: n - 1 }, (_, k) => (me + k + 1) % n);
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight, top: 48 });
  const header = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth, h = el.clientHeight, top = header.current?.offsetHeight ?? 48;
      setSize((s) => (s.w === w && s.h === h && s.top === top ? s : { w, h, top }));
    };
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    if (header.current) o.observe(header.current);
    return () => o.disconnect();
  }, []);
  const L = layoutTable(size.w, size.h, others.length, hand.length, size.top, v.rules.mode === "flip");
  const turnAt = v.turn === me ? { x: size.w / 2, y: size.h - L.handH / 2 } : L.seats[others.indexOf(v.turn)] ?? { x: size.w / 2, y: L.cy };

  /* ---------- 手牌：点一下出牌，或者往上拖到牌桌 ---------- */
  const drag = useRef<{ id: number; x: number; y: number; el: HTMLElement; on: boolean } | null>(null);
  const [aim, setAim] = useState(false);
  const dragEnd = (e: React.PointerEvent, c: Card, cancel = false) => {
    const d = drag.current;
    drag.current = null;
    setAim(false);
    if (!d?.on) return;
    d.el.classList.remove("drag");
    const up = d.y - e.clientY;
    if (!cancel && up > Math.min(90, L.cardW * 1.1)) pickCard(c, d.el.querySelector(".un-card"));
    d.el.style.removeProperty("--dx");
    d.el.style.removeProperty("--dy");
  };
  const moved = useRef(false);

  /* ---------- 状态 ---------- */
  const canUno = !!mine && !mine.uno && !mine.out && myPlace === null && (myCount === 1 || (myCount === 2 && myTurn));
  const catchable = live.unoWindow !== null && live.unoWindow !== me && myPlace === null && !mine?.out ? live.unoWindow : null;
  const alive = Array.from({ length: n }, (_, i) => i).filter((i) => !v.players[i]!.out && v.players[i]!.place === null);
  const steps = (() => {
    let i = v.turn, k = 0;
    while (i !== me && k <= n) { i = (((i + v.dir) % n) + n) % n; if (alive.includes(i)) k++; }
    return k;
  })();
  const nextUp = (() => { let i = me; for (let k = 0; k < n; k++) { i = (((i + v.dir) % n) + n) % n; if (i !== me && alive.includes(i)) return i; } return -1; })();
  const last = v.log.at(-1);
  const heat = v.pending >= 10 ? 3 : v.pending >= 6 ? 2 : v.pending >= 2 ? 1 : 0;
  const watching = myPlace !== null || !!mine?.out;

  return (
    <FlipSideCtx.Provider value={v.rules.mode === "flip" ? v.side : null}>
      <div ref={root} className={`un-game mode-${v.rules.mode} col-${v.color} side-${v.side} s-${L.size} k-${L.kind}` + (aim ? " aiming" : "") + (myTurn ? " my-turn" : "")} data-dir={v.dir} data-testid="un-game"
        onScroll={(e) => { if (e.target === e.currentTarget) e.currentTarget.scrollTop = e.currentTarget.scrollLeft = 0; }}
        style={{ "--pile": L.pileW + "px", "--hand": L.cardW + "px", "--seat": L.seatW + "px" } as React.CSSProperties}>
        <Scene kind={L.kind} box={L.scene} color={v.color} dir={v.dir} />
        <div className="un-turnlight" style={{ transform: `translate(${turnAt.x}px,${turnAt.y}px)` }} data-me={v.turn === me || undefined} aria-hidden="true" />
        <div className={"un-bloom c-" + v.color} style={{ left: L.cx, top: L.cy }} aria-hidden="true" />
        <div className={"un-heat h" + heat} aria-hidden="true" />

        <div className="un-top-wrap" ref={header}>
          <header className="un-top">
            <span className="un-round">{v.rules.mode === "mercy" ? "无情版" : v.rules.mode === "flip" ? `Flip · ${v.side === "dark" ? "暗面" : "亮面"}` : "经典版"}{v.rules.target ? ` · 第 ${v.round} 局` : ""}{v.rules.playOut && <small>打完才结束</small>}</span>
            <div className="un-top-tools">
              <button ref={rulesButton} className="un-btn un-mini" onClick={() => setRulesOpen(true)}>规则</button>
              <button className="un-btn un-mini" aria-pressed={sound} onClick={() => { setSoundOn(!sound); setSound(!sound); }}>{sound ? "音效开" : "音效关"}</button>
            </div>
          </header>
          {vote && (
            <div className={"un-vote" + (vote.target === me ? " me" : "")} data-testid="un-vote">
              {vote.target === me ? (
                <>
                  <span>大家觉得你可能挂机了，{vote.votes}/{vote.need} 人同意让人机接替你</span>
                  <button className="un-btn un-primary" disabled={busy} data-testid="un-vote-here" onClick={() => void send({ type: "VOTE_NO" })}>我还在！</button>
                </>
              ) : (
                <>
                  <span>{name(vote.by)}发起投票：让人机接替 <b>{name(vote.target)}</b>（{vote.votes}/{vote.need}）</span>
                  {vote.by === me ? (
                    <button className="un-btn" disabled={busy} onClick={() => void send({ type: "VOTE_NO" })}>撤回</button>
                  ) : vote.mine ? (
                    <button className="un-btn" disabled={busy} onClick={() => void send({ type: "VOTE_NO" })}>改为不同意</button>
                  ) : (
                    <button className="un-btn un-primary" disabled={busy} data-testid="un-vote-yes" onClick={() => void send({ type: "VOTE_KICK", seat: vote.target })}>同意</button>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {others.map((i, k) => {
          const p = v.players[i]!, sp = seatPlayer(i), at = L.seats[k]!, turn = v.turn === i && !ended;
          const backs = v.backs[i], open = canAfk(i);
          return (
            <div key={i} data-seat={i} data-testid={"un-opp-" + i}
              className={"un-opp" + (turn ? " turn" : "") + (p.out ? " out" : "") + (p.place !== null ? " done" : "") + (p.count === 1 ? " last" : "") + (open ? " tappable" : "") + (vote?.target === i ? " voted" : "")}
              style={{ left: at.x, top: at.y }}
              role={open ? "button" : undefined} tabIndex={open ? 0 : undefined} aria-label={open ? `处理 ${p.name} 的托管` : undefined}
              onClick={open ? (e) => openAfk(i, e.currentTarget) : undefined}
              onKeyDown={open ? (e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                if (!e.repeat) openAfk(i, e.currentTarget);
              } : undefined}>
              <span className={"un-avatar a" + (i % 8)} aria-hidden="true">
                {[...p.name.replace(/^人机/, "") || p.name][0]}
                {p.place !== null && <em className={"un-medal m" + Math.min(p.place, 4)}>{p.place}</em>}
                {i === nextUp && !ended && !watching && <em className="un-next">下家</em>}
              </span>
              {p.place === null && !p.out && (backs?.length
                ? <span className="un-fan un-backs" title="他手牌朝外的那一面">{backs.slice(0, 14).map((f, j) => <i key={j} className={"un-back-chip " + (f.c ? "c-" + f.c : "wild")}>{f.k === "n" ? f.v : SYMBOL[f.k] || "★"}</i>)}</span>
                : <span className="un-fan" aria-hidden="true">{Array.from({ length: Math.min(p.count, 7) }, (_, j, m = Math.min(p.count, 7)) => <i key={j} style={{ "--i": j - (m - 1) / 2 } as React.CSSProperties} />)}</span>)}
              <span className="un-plate">
                <b className="un-oname">{p.name}</b>
                {p.place !== null ? <em className="un-state">第 {p.place} 名</em> : p.out ? <em className="un-state">出局</em> : <em key={p.count} className="un-count">{p.count}<small>张</small></em>}
              </span>
              {(sp?.bot && !p.name.startsWith("人机")) && <em className="un-tag-bot">托管</em>}
              {sp && !sp.bot && !sp.connected && <em className="un-tag-off">离线</em>}
              {v.rules.target > 0 && <small className="un-oscore">{p.total} 分</small>}
              {p.uno && p.count === 1 && <em className="un-uno-tag">UNO</em>}
              {catchable === i && <i className="un-catch-mark" aria-hidden="true">没喊 UNO</i>}
            </div>
          );
        })}

        <div className="un-center-piles" style={{ left: L.cx, top: L.cy }}>
          <button className={"un-deck" + (myTurn && v.drawnId === null ? " ready" : "")} data-testid="un-draw-pile" disabled={!myTurn || v.drawnId !== null || busy} onClick={() => void send({ type: "DRAW" })} aria-label="摸牌堆" data-thick={Math.min(4, Math.ceil(v.deckCount / 22))}>
            <span className="un-tilt"><i className="un-deck-body" /><span className="un-deck-top"><FlipSideCtx.Provider value={v.deckBack ? (v.side === "light" ? "dark" : "light") : null}><CardFace card={v.deckBack ? { id: -9, ...v.deckBack } : null} size="lg" /></FlipSideCtx.Provider></span></span>
            <small>{v.deckCount} 张{v.deckBack ? " · 背面" : ""}</small>
          </button>
          <div className={"un-pile c-" + v.color}>
            <span className="un-tilt">
              <span className="un-pile-slot">
                {v.recent.slice(-4).map((c) => <span key={c.id} className={"un-pile-card" + (c.id === v.top.id ? " top" : "")} style={{ rotate: pileTilt(c.id) + "deg" }}><CardFace card={c} size="lg" /></span>)}
              </span>
            </span>
            <span key={v.color} className={"un-color-dot c-" + v.color}>{COLOR_CN[v.color]}</span>
            {v.pending > 0 && <span key={v.pending} className={"un-pending h" + heat} data-testid="un-pending">+{v.pending}</span>}
          </div>
        </div>

        <p className="un-log" aria-live="polite" style={{ top: L.barY }}><span key={last?.seq}>{last ? eventText(last, name) : ""}</span></p>

        <section className="un-bar" style={{ top: L.barY, height: L.barH }}>
          <span className={"un-self a" + (me % 8) + (myTurn ? " turn" : "")} aria-hidden="true">{[...(mine?.name ?? "我")][0]}{myPlace !== null && <em className={"un-medal m" + Math.min(myPlace, 4)}>{myPlace}</em>}</span>
          {v.phase === "ROULETTE" && v.roulette?.victim === me ? (
            <div className="un-prompt">{v.roulette?.why === "flip" ? "翻过来是万能牌，你来选颜色" : "颜色轮盘！选一种颜色，一直翻到它为止"}</div>
          ) : v.phase === "ROULETTE" ? (
            <div className="un-prompt">等 {name(v.roulette!.victim)} 选颜色…</div>
          ) : ended ? (
            <div className="un-prompt">这一局打完了</div>
          ) : watching ? (
            <div className="un-prompt"><b>{myPlace !== null ? `你是第 ${myPlace} 名` : "你已出局"}</b><small>还剩 {alive.length} 个人，看他们打完</small></div>
          ) : v.turn === me && v.phase === "PLAY" ? (
            <div className="un-actions">
              <span key={String(v.pending) + v.drawnId + v.drawColor} className="un-yourturn">{v.drawColor ? `被抽${COLOR_CN[v.color]}` : v.pending > 0 ? `被罚 +${v.pending}` : v.drawnId !== null ? "这张能出" : "轮到你"}<small>{v.pending > 0 && live.playable.length ? "接上罚牌，或者认罚" : v.drawnId !== null ? "点亮着的牌出掉" : v.pending > 0 || v.drawColor ? "没有能接的牌" : live.playable.length ? "点牌或往上拖" : "没有能出的牌"}</small></span>
              {v.canChallenge && <button className="un-btn un-warn" data-testid="un-challenge" disabled={!myTurn || busy} onClick={() => void send({ type: "CHALLENGE" })}>质疑{v.top.k === "w4" ? " +4" : ""}</button>}
              {v.drawnId !== null
                ? <button className="un-btn" data-testid="un-pass" disabled={!myTurn || busy} onClick={() => void send({ type: "PASS" })}>留着，不出</button>
                : <button className={"un-btn" + (live.playable.length ? "" : " un-primary")} data-testid="un-draw" disabled={!myTurn || busy} onClick={() => void send({ type: "DRAW" })}>{v.drawColor ? `摸到${COLOR_CN[v.color]}为止` : v.pending > 0 ? `摸 ${v.pending} 张` : v.rules.drawUntil ? "摸到能出" : "摸一张"}</button>}
            </div>
          ) : (
            <div className="un-prompt">等 {name(v.turn)} 出牌…<small className="un-eta">{steps <= 1 ? "下一个就是你" : `再过 ${steps - 1} 人到你`}</small></div>
          )}
          {v.rules.mode === "mercy" && myCount >= 15 && <span className={"un-mercy-warn" + (myCount >= 21 ? " hot" : "")} title="手牌满 25 张出局">{myCount}<small>/{MERCY_LIMIT}</small></span>}
          {catchable !== null && (
            <button key={catchable} className="un-hammer" data-testid="un-catch" onClick={() => void send({ type: "CATCH", target: catchable })} aria-label={"锤 " + name(catchable) + "，罚他摸 2 张"}>
              <i dangerouslySetInnerHTML={{ __html: HAMMER }} /><span><b>锤他</b><small>{name(catchable)}</small></span>
            </button>
          )}
          {!watching && !ended && <button className={"un-uno-btn" + (canUno ? " ready" : "")} data-testid="un-uno" disabled={!canUno} onClick={() => void send({ type: "UNO" })}><span>UNO!</span></button>}
        </section>

        <section className="un-hand" data-testid="un-hand" style={{ height: L.handH }}>
          {watching && !hand.length && <p className="un-done"><b>{myPlace !== null ? `第 ${myPlace} 名` : "出局"}</b>{myPlace !== null ? "手牌全部出完，坐着看戏吧" : `手牌满了 ${MERCY_LIMIT} 张`}</p>}
          {hand.map((c, k) => {
            const s = L.hand[k]!, ok = live.playable.includes(c.id) && !ended;
            return (
              <button key={c.id} type="button" data-cid={c.id} data-tid={"un-card-" + c.id} aria-label={cardText(c)}
                className={"un-hc" + (ok && (myTurn || v.rules.jumpIn) ? " ok" : "") + (myTurn && !ok ? " dim" : "")}
                style={{ "--x": s.x + "px", "--y": s.y + "px", "--r": s.r + "deg", zIndex: k + 1 } as React.CSSProperties}
                onPointerDown={(e) => { if (e.button) return; moved.current = false; drag.current = { id: c.id, x: e.clientX, y: e.clientY, el: e.currentTarget, on: false }; }}
                onPointerMove={(e) => {
                  const d = drag.current;
                  if (!d || d.id !== c.id) return;
                  const dx = e.clientX - d.x, dy = e.clientY - d.y;
                  if (!d.on && Math.hypot(dx, dy) > 9) { d.on = moved.current = true; d.el.classList.add("drag"); try { d.el.setPointerCapture(e.pointerId); } catch { /* 指针已松开 */ } }
                  if (!d.on) return;
                  d.el.style.setProperty("--dx", dx + "px");
                  d.el.style.setProperty("--dy", dy + "px");
                  setAim(-dy > Math.min(90, L.cardW * 1.1) && live.playable.includes(c.id));
                }}
                onPointerUp={(e) => dragEnd(e, c)} onPointerCancel={(e) => dragEnd(e, c, true)}
                onClick={(e) => { if (moved.current) { moved.current = false; return; } pickCard(c, e.currentTarget.querySelector(".un-card")); }}>
                <CardFace card={c} />
              </button>
            );
          })}
        </section>

        <div className="un-dim" aria-hidden="true" />
        <div className="un-black" aria-hidden="true" />
        <canvas className="un-bits" aria-hidden="true" />
        <div className="un-fx" aria-hidden="true" />

        {wildFor && <Modal wheel onClose={() => setWildFor(null)} title="选一种颜色">
          <ColorRow dark={v.side === "dark"} hand={v.hand.filter((c) => c.id !== wildFor.id)} onPick={(color) => { const c = wildFor; setWildFor(null); playCard(c, color); }} />
        </Modal>}
        {v.phase === "ROULETTE" && v.roulette?.victim === me && live.phase === "ROULETTE" && (
          <div className="un-pick" style={{ left: L.cx, top: L.cy }}><ColorRow dark={v.side === "dark"} hand={v.hand} onPick={(c) => void send({ type: "PICK", color: c })} /></div>
        )}
        {sevenFor && <Modal onClose={() => setSevenFor(null)} title="出 7：和谁换手牌？">
          <div className="un-targets">
            {others.filter((i) => alive.includes(i)).map((i) => (
              <button key={i} className="un-btn" onClick={() => { const c = sevenFor; setSevenFor(null); playCard(c, undefined, i); }}>{name(i)} · {v.players[i]!.count} 张</button>
            ))}
          </div>
        </Modal>}
        {afk !== null && canAfk(afk) && (
          <Modal
            onClose={() => setAfk(null)}
            title={`${name(afk)} 好像挂机了？`}
            restoreFocus={() => {
              const trigger = afkTrigger.current;
              return !afkConfirmed.current && trigger?.isConnected && trigger.tabIndex >= 0 ? trigger : rulesButton.current;
            }}
          >
            <div className="un-afk-sheet">
              <p className="un-afk-tip">
                让人机接替后，人机会替他把这局打完，他会被移出本局（下一局可以重新加入）。
                {!seatPlayer(afk)?.connected && " 他现在已经离线。"}
              </p>
              {host ? (
                <button className="un-btn un-primary" disabled={busy} data-testid="un-takeover" onClick={() => { afkConfirmed.current = true; void send({ type: "TAKEOVER", seat: afk }); setAfk(null); }}>
                  让人机接替他
                </button>
              ) : vote && vote.target !== afk ? (
                <p className="un-afk-tip">已经有一个投票在进行，等它结束再发起。</p>
              ) : (
                <button
                  className="un-btn un-primary"
                  disabled={busy || (vote?.target === afk && vote.mine)}
                  data-testid="un-vote-start"
                  onClick={() => { afkConfirmed.current = true; void send({ type: "VOTE_KICK", seat: afk }); setAfk(null); }}
                >
                  {vote?.target === afk ? (vote.mine ? "你已同意" : "同意投票") : "发起投票让人机接替"}（需要 {Math.max(1, Math.floor(snap.seats.filter((id, j) => { if (j === afk) return false; const x = snap.players.find((p) => p.playerId === id); return !!x && !x.bot; }).length / 2) + 1)} 票）
                </button>
              )}
            </div>
          </Modal>
        )}
        {rulesOpen && <RulesModal rules={v.rules} onClose={() => setRulesOpen(false)} />}
      </div>
    </FlipSideCtx.Provider>
  );
}
