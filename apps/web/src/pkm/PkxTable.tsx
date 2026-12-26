import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { FanEntry } from "../../../../packages/splendor-pokemon/src/fan-types.ts";
import type { PkmBall, PkmCard, PkmColor, PkmGameView, PkmPublicPlayer, PkmStage, PkmTokens } from "../../../../packages/splendor-pokemon/src/types.ts";
import type { PkmRoomSnapshot } from "../../../../packages/shared/src/pkm-protocol.ts";
import { cardArtSrc, ballSrc } from "./PkmArt.tsx";
import { BALLS, BALL_NAME, COLORS, STAGE, blindDecks, captureCost, costText, evoProgress, fits, sameBalls, total, zeroBalls } from "./pkm-view.ts";
import type { PkmNet } from "./pkm-net.ts";
import type { PkmBeat } from "./pkm-capture.ts";

export const trainerSrc = (t: string) => "/assets/pkm/trainers/" + t + ".webp";
export const trainerFull = (t: string) => "/assets/pkm/trainers/" + t + "-full.webp";
const SHORT_NAME: Record<PkmBall, string> = { red: "精灵", blue: "超级", black: "高级", pink: "治愈", yellow: "先机", master: "大师" };
/** First printed card art per Pokédex number (some species only have a later print, e.g. 075-2). */
const ART_BY_DEX: Record<number, string> = {1: "pkm-001-1", 2: "pkm-002-1", 3: "pkm-003-1", 4: "pkm-004-1", 5: "pkm-005-1", 6: "pkm-006-1", 7: "pkm-007-1", 8: "pkm-008-1", 9: "pkm-009-1", 10: "pkm-010-1", 11: "pkm-011-1", 12: "pkm-012-1", 13: "pkm-013-1", 14: "pkm-014-1", 15: "pkm-015-1", 16: "pkm-016-1", 17: "pkm-017-1", 18: "pkm-018-1", 29: "pkm-029-1", 30: "pkm-030-1", 31: "pkm-031-1", 43: "pkm-043-1", 44: "pkm-044-1", 45: "pkm-045-1", 60: "pkm-060-1", 61: "pkm-061-1", 62: "pkm-062-1", 63: "pkm-063-1", 64: "pkm-064-1", 65: "pkm-065-1", 66: "pkm-066-1", 67: "pkm-067-1", 68: "pkm-068-1", 69: "pkm-069-1", 70: "pkm-070-1", 71: "pkm-071-1", 74: "pkm-074-1", 75: "pkm-075-1", 76: "pkm-076-1", 92: "pkm-092-1", 93: "pkm-093-1", 94: "pkm-094-1", 131: "pkm-131-1", 132: "pkm-132-1", 133: "pkm-133-1", 142: "pkm-142-1", 143: "pkm-143-1", 144: "pkm-144-1", 145: "pkm-145-1", 146: "pkm-146-1", 147: "pkm-147-1", 148: "pkm-148-1", 149: "pkm-149-1", 150: "pkm-150-1", 151: "pkm-151-1"};
const evoArtId = (dex: number) => ART_BY_DEX[dex];

export function Ball({ color, size }: { color: PkmBall; size?: number }) {
  return <img className="pkx-ball" src={ballSrc(color)} alt="" draggable={false} data-pkm-ball={color}
    style={size ? { width: size, height: size } : undefined}/>;
}

function Num({ color, n, label }: { color: PkmBall; n: number; label?: string }) {
  return <span className="pkx-num" data-color={color} role="img" aria-label={label ?? BALL_NAME[color] + " " + n}>
    <Ball color={color}/><b>{n}</b></span>;
}

export function PkxCard({ card, eligible, selected, onPick, big, deal, cost: costIn, bonusNote, costNote, kind, short }: {
  card: PkmCard; eligible?: boolean; selected?: boolean; onPick?: (c: PkmCard) => void; big?: boolean; deal?: number;
  cost?: Partial<PkmTokens>; bonusNote?: string; costNote?: string; kind?: "mega" | "shop" | "alternate"; short?: number;
}) {
  const cost = { ...zeroBalls(), ...(costIn ?? captureCost(card)) };
  const evo = card.evolution;
  const evoArt = evo ? evoArtId(evo.toDex) : undefined;
  const Tag = onPick ? "button" : "div";
  return <Tag {...(onPick ? { type: "button" as const, onClick: () => onPick(card), "aria-pressed": !!selected } : {})}
    className="pkx-card" data-big={big || undefined} data-kind={kind} data-deal={deal === undefined ? undefined : ""}
    style={deal === undefined ? undefined : { "--deal": deal } as CSSProperties} data-color={card.bonus.color} data-stage={card.stage}
    data-pkm-card={card.id} data-eligible={!!eligible}
    aria-label={card.name + "，" + STAGE[card.stage] + "，" + card.points + "分，捕捉后永久折扣" + BALL_NAME[card.bonus.color] + card.bonus.amount
      + "，捕捉费用：" + costText(card) + (evo ? "，进化成" + evo.toName + "需要" + BALL_NAME[evo.color] + "折扣" + evo.amount : "")}>
    <span className="pkx-top" aria-hidden="true">
      <b className="pkx-score" data-zero={card.points === 0 || undefined}>{card.points}</b>
      {evo ? <span className="pkx-evo" title={"进化成" + evo.toName}><span className="pkx-evo-arrow">➜</span>
        {evoArt ? <img src={cardArtSrc(evoArt)} alt=""/> : <i>{evo.toName.slice(0, 1)}</i>}
        <span className="pkx-evo-cost"><b>{evo.amount}</b><Ball color={evo.color}/></span>
      </span> : <span/>}
      <span className="pkx-bonus">{bonusNote ? <small className="pkx-note">{bonusNote}</small>
        : Array.from({ length: card.bonus.amount }, (_, i) => <Ball key={i} color={card.bonus.color}/>)}</span>
    </span>
    <span className="pkx-art"><img src={cardArtSrc(card.id, card.fanArt)} alt="" decoding="async" draggable={false}/></span>
    <span className="pkx-cost" aria-hidden="true">
      {costNote ? <small className="pkx-note">{costNote}</small> : BALLS.every(c => !cost[c]) ? <small className="pkx-note">免费</small> : null}
      {!costNote && BALLS.map(c => cost[c] ? <span key={c} className="pkx-cost-chip" data-color={c}><b>{cost[c]}</b><Ball color={c}/></span> : null)}
    </span>
    <span className="pkx-foot" aria-hidden="true">
      <span className="pkx-name" data-len={card.name.length >= 6 ? "6" : card.name.length >= 5 ? "5" : undefined}>{card.name}</span>
      {!!short && <span className="pkx-short">差{short}</span>}
    </span>
  </Tag>;
}

export type TableOverlay = "take" | "reserve" | "discard" | "evolution";

function Tier({ stage, view, selected, pick, eligible, deck, short }: {
  stage: PkmStage; view: PkmGameView; selected: PkmCard | null; pick: (c: PkmCard) => void; eligible: (id: string) => boolean;
  deck?: () => void; short?: (c: PkmCard) => number;
}) {
  const head = <><b>{STAGE[stage]}</b><small className="pkx-deck-n">{view.deckCounts[stage]}</small></>;
  return <section className="pkx-tier" data-tier={stage} aria-label={STAGE[stage]}>
    {deck ? <button type="button" className="pkx-deck" data-live="true" onClick={deck} aria-label={"从" + STAGE[stage] + "牌堆暗抽预订，剩 " + view.deckCounts[stage] + " 张"}>{head}</button>
      : <header className="pkx-deck" aria-label={STAGE[stage] + "牌堆剩 " + view.deckCounts[stage] + " 张"}>{head}</header>}
    <div className="pkx-row">{view.market[stage].map((card, i) => card
      ? <PkxCard key={card.id} card={card} selected={selected?.id === card.id} eligible={eligible(card.id)} onPick={pick} deal={i} short={short?.(card)}/>
      : <div key={"e" + i} className="pkx-card pkx-empty">已空</div>)}</div>
  </section>;
}

function BeatToast({ beat, who, mine }: { beat: PkmBeat; who: string; mine: boolean }) {
  const name = mine ? "你" : who;
  if (beat.from) return <div className="pkx-beat pkx-evolve" data-pkm-beat="evolve" data-version={beat.version} role="status">
    <div className="pkx-evo-stage" aria-hidden="true">
      <i className="pkx-evo-rays"/><i className="pkx-evo-glow"/>
      {Array.from({ length: 10 }, (_, i) => <i key={i} className="pkx-evo-spark" style={{ "--i": i } as CSSProperties}/>)}
      <div className="pkx-evo-from"><PkxCard card={beat.from}/></div>
      <div className="pkx-evo-to"><PkxCard card={beat.card}/></div>
    </div>
    <p className="pkx-evo-line1">咦？{beat.from.name}的样子……</p>
    <p className="pkx-evo-line2"><b>{name}</b> 的{beat.from.name}进化成了<b>{beat.card.name}</b>！</p>
  </div>;
  return <div className="pkx-beat" data-pkm-beat="capture" data-version={beat.version} role="status">
    <div className="pkx-beat-cards"><div className="pkx-beat-to"><PkxCard card={beat.card}/></div></div>
    <p><b>{name}</b> 捕捉了<b>{beat.card.name}</b>！</p>
  </div>;
}

function visibleRect(el: Element | null | undefined) {
  const r = el?.getBoundingClientRect();
  if (!r || !r.width || !r.height) return undefined;
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (x <= 0 || x >= innerWidth || y <= 0 || y >= innerHeight) return undefined;
  // A partly scrolled-away element may still have a non-zero DOMRect.
  for (let a = el?.parentElement; a && a !== document.body; a = a.parentElement) {
    const style = getComputedStyle(a);
    if (style.overflowX === "visible" && style.overflowY === "visible") continue;
    const clip = a.getBoundingClientRect();
    if (style.overflowX !== "visible" && (x <= clip.left || x >= clip.right)) return undefined;
    if (style.overflowY !== "visible" && (y <= clip.top || y >= clip.bottom)) return undefined;
  }
  return r;
}

function tableMotionAllowed(enabled: boolean) {
  return enabled && (typeof matchMedia === "undefined" || !matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function flyNode(flights: Set<Animation>, node: HTMLElement, from: DOMRect, to: DOMRect, delay = 0, ms = 560) {
  if (typeof node.animate !== "function") return;
  Object.assign(node.style, { position: "fixed", left: from.left + "px", top: from.top + "px", width: from.width + "px", height: from.height + "px",
    zIndex: "9998", boxSizing: "border-box", pointerEvents: "none", margin: "0" });
  document.body.appendChild(node);
  const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const end = Math.max(.18, Math.min(1, to.height / from.height * .9));
  const anim = node.animate([
    { transform: "translate(0,0) scale(1)", opacity: 1 },
    { transform: `translate(${dx * .45}px, ${dy * .45 - 50}px) scale(${(1 + end) / 2 + .08})`, opacity: 1, offset: .5 },
    { transform: `translate(${dx}px, ${dy}px) scale(${end})`, opacity: .15 },
  ], { duration: ms, delay, easing: "cubic-bezier(.35,.6,.35,1)", fill: "backwards" });
  flights.add(anim);
  const remove = () => { flights.delete(anim); node.remove(); };
  anim.onfinish = remove;
  anim.oncancel = remove;
}
const STAGES_ALL = [1, 2, 3, "rare", "legendary"] as const;

function useTableMotion(view: PkmGameView, mySeat: string | null, motion: boolean) {
  const root = useRef<HTMLElement>(null);
  const flights = useRef(new Set<Animation>());
  const prev = useRef<PkmGameView | null>(null);
  const rects = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const current = flights.current;
    const cancel = () => { for (const animation of current) animation.cancel(); };
    const reduced = typeof matchMedia === "undefined" ? undefined : matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => { if (reduced?.matches) cancel(); };
    reduced?.addEventListener?.("change", change);
    return () => { reduced?.removeEventListener?.("change", change); cancel(); };
  }, [motion]);

  useLayoutEffect(() => {
    const old = prev.current;
    prev.current = view;
    const board = root.current;
    if (!board) return;
    if (old && old !== view && tableMotionAllowed(motion) && old.turnPlayerId) {
      const actor = old.turnPlayerId;
      const chip = [...board.querySelectorAll<HTMLElement>(`[data-pkx-seat="${CSS.escape(actor)}"]`)]
        .map(visibleRect).find(r => r !== undefined);
      const mineTarget = actor === mySeat ? visibleRect(board.querySelector("[data-pkx-team]")) : undefined;
      // The short landscape layout has a compact player row, but flies cards into the centre of its header.
      const landscape = typeof matchMedia !== "undefined" && matchMedia("(max-height:520px) and (orientation: landscape)").matches;
      const cardTarget = landscape ? visibleRect(board.querySelector(".pkx-bar")) : mineTarget ?? chip;
      const now = new Set(STAGES_ALL.flatMap(s => view.market[s]).filter(Boolean).map(c => c!.id));
      const marketLeaving = STAGES_ALL.flatMap(s => old.market[s]).filter((c): c is PkmCard => !!c && !now.has(c.id));
      const beforeCaptured = new Set(old.players.find(p => p.id === actor)?.captured.map(c => c.id));
      const afterCaptured = new Set(view.players.find(p => p.id === actor)?.captured.map(c => c.id));
      // Only our own reserved list is available; require a newly acquired card, not just a missing reservation.
      const capturedReservation = actor === mySeat ? (old.own?.reserved ?? []).filter(c => afterCaptured.has(c.id) && !beforeCaptured.has(c.id)) : [];
      let i = 0;
      for (const c of [...marketLeaving, ...capturedReservation]) {
        const from = rects.current.get(c.id);
        const reservedByMe = actor === mySeat && !!view.own?.reserved.some(r => r.id === c.id);
        const target = reservedByMe && !landscape ? visibleRect(board.querySelector(".pkx-side-res, .pkx-reserved")) ?? cardTarget : cardTarget;
        if (!from || !target) continue;
        const img = document.createElement("img");
        img.src = cardArtSrc(c.id, c.fanArt); img.alt = ""; img.className = "pkx-fly-card";
        flyNode(flights.current, img, from, target, 80 * i++, 700);
      }
      if (chip) {
        let k = 0;
        for (const b of BALLS) {
          const diff = view.supply[b] - old.supply[b];
          const bank = visibleRect(board.querySelector(`.pkx-bank-ball[data-color="${b}"] img`));
          if (!bank || !diff) continue;
          if (diff < 0 && actor === mySeat) continue;
          const held = actor === mySeat ? visibleRect(board.querySelector(`.pkx-mine-cell[data-color="${b}"] img`)) : undefined;
          const seat = held ?? new DOMRect(chip.left + chip.width / 2 - 12, chip.top + chip.height / 2 - 12, 24, 24);
          for (let n = 0; n < Math.min(Math.abs(diff), 4); n++) {
            const img = document.createElement("img"); img.src = ballSrc(b); img.alt = ""; img.className = "pkx-fly";
            if (diff < 0) flyNode(flights.current, img, bank, seat, 70 * k++, 520);
            else flyNode(flights.current, img, seat, bank, 90 * k++, 520);
          }
        }
      }
    }
    const next = new Map<string, DOMRect>();
    board.querySelectorAll<HTMLElement>(".pkx-board [data-pkm-card], [data-pkm-reserved]").forEach(el => {
      const id = el.dataset.pkmCard ?? el.dataset.pkmReserved;
      const r = visibleRect(el);
      if (id && r) next.set(id, r);
    });
    rects.current = next;
  });

  function flyBall(color: PkmBall, from: HTMLElement) {
    if (!tableMotionAllowed(motion)) return;
    const to = visibleRect(root.current?.querySelector(".pkx-info"));
    const a = visibleRect(from.querySelector("img"));
    if (!to || !a) return;
    const img = document.createElement("img");
    img.src = ballSrc(color); img.className = "pkx-fly"; img.alt = "";
    const tray = new DOMRect(to.left + 28, to.top + (to.height - a.height) / 2, a.width, a.height);
    flyNode(flights.current, img, a, tray, 0, 380);
  }
  return { root, flyBall };
}

/** 平板：右栏操作区下面空着一大块，训练家板放那里展开。宽屏右栏是战报，横屏手机右栏太矮，都留在牌区下面。 */
const SIDE_TEAM = "(min-width:700px) and (max-width:1099px) and (min-height:521px)";
const sideTeamNow = () => typeof matchMedia !== "undefined" && matchMedia(SIDE_TEAM).matches;
function watchSideTeam(change: () => void) {
  if (typeof matchMedia === "undefined") return () => {};
  const q = matchMedia(SIDE_TEAM);
  // 旧版 iPad Safari 没有 addEventListener
  if (!q.addEventListener) { q.addListener(change); return () => q.removeListener(change); }
  q.addEventListener("change", change);
  return () => q.removeEventListener("change", change);
}

/** 展开的训练家板：按折扣颜色分行，每只都摊开，下面写清楚进化成谁、要几点折扣、还差多少。 */
function SideTeam({ me, view, trainer, inspect, selectedId, eligible, pick }: {
  me: PkmPublicPlayer; view: PkmGameView; trainer: string; inspect: (c: PkmCard) => void;
  selectedId?: string; eligible: (id: string) => boolean; pick: (c: PkmCard) => void;
}) {
  const reserved = view.own?.reserved ?? [];
  return <section className="pkx-side" data-pkx-team="" aria-label="我的训练家板">
    <header><img className="pkx-avatar" src={trainerSrc(trainer)} alt=""/><b>我的训练家板</b><small>{me.captured.length} 只 · 预订 {me.reservedCount}/3</small></header>
    {!!reserved.length && <div className="pkx-side-row pkx-side-res" aria-label="我的预订">
      <span className="pkx-side-head"><Ball color="master"/><b>预订</b></span>
      <div className="pkx-side-cards">{reserved.map(c => <button type="button" key={c.id} className="pkx-side-card" data-pkm-reserved={c.id}
        data-eligible={eligible(c.id)} aria-pressed={selectedId === c.id} onClick={() => pick(c)} aria-label={"已预订：" + c.name + (eligible(c.id) ? "，可以捕捉" : "")}>
        <img className="pkx-side-art" src={cardArtSrc(c.id, c.fanArt)} alt=""/><small>{eligible(c.id) ? "可捕捉" : c.name}</small></button>)}</div>
    </div>}
    {COLORS.map(c => {
      const team = me.captured.filter(x => x.bonus.color === c);
      return <div key={c} className="pkx-side-row" data-color={c} data-empty={!team.length || undefined}>
        <span className="pkx-side-head" role="img" aria-label={BALL_NAME[c] + "，永久折扣 " + me.bonuses[c]}><Ball color={c}/><b>+{me.bonuses[c]}</b></span>
        <div className="pkx-side-cards">{team.length ? team.map(x => {
          const evo = x.evolution, p = evoProgress(x, me.bonuses, view), art = evo ? evoArtId(evo.toDex) : undefined;
          const note = p.state === "ready" ? "可进化" : p.state === "wait" ? "等出场" : p.state === "short" ? "差" + p.short : "不再进化";
          return <button type="button" key={x.id} className="pkx-side-card" data-evo={p.state} onClick={() => inspect(x)}
            aria-label={x.name + (evo ? "，进化成" + evo.toName + "需要" + BALL_NAME[evo.color] + "折扣" + evo.amount + "，" + (p.state === "wait" ? "折扣够了，" + evo.toName + "还没出场" : note) : "，不再进化")}>
            <img className="pkx-side-art" src={cardArtSrc(x.id, x.fanArt)} alt=""/>
            {evo && <span className="pkx-side-evo"><i>➜</i>{art ? <img src={cardArtSrc(art)} alt=""/> : <em>{evo.toName.slice(0, 1)}</em>}<b>{evo.amount}</b><Ball color={evo.color}/></span>}
            <small>{note}</small>
          </button>;
        }) : <span className="pkx-side-none">还没有</span>}</div>
      </div>;
    })}
  </section>;
}

export function PkxTable({ net, room, view, left, selected, select, open, openMore, showPlayer, inspectCard, capture, reserve, take, flash, beat, fan, motion }: {
  net: PkmNet; room: PkmRoomSnapshot; view: PkmGameView; left: number | null; selected: PkmCard | null;
  select: (card: PkmCard | null) => void; open: (kind: TableOverlay) => void; openMore: () => void; showPlayer: (id: string) => void;
  inspectCard: (card: PkmCard) => void; capture: (id: string) => void; reserve: (id: string) => void;
  take: (balls: PkmTokens) => void; flash: string; beat: PkmBeat | null; motion: boolean;
  fan?: { openEntry: (id: string) => void; openTab: (t: "mega" | "shop" | "guide") => void };
}) {
  const { root, flyBall } = useTableMotion(view, room.mySeat, motion);
  const me = view.players.find(p => p.id === room.mySeat);
  const sideTeam = useSyncExternalStore(watchSideTeam, sideTeamNow, () => false);
  const turnName = room.players.find(p => p.id === view.turnPlayerId)?.name ?? "同桌";
  const now = view.turnPlayerId === room.mySeat ? view.legal : null;
  const disable = net.busy || !net.online;
  const isDiscard = !!now?.discardCount;
  const tryEvolution = !!now && view.phase === "evolution";
  const canTake = !!now?.takes.length;
  const pay = selected ? now?.captures.find(c => c.cardId === selected.id)?.payment : undefined;
  const canReserve = !!selected && !!now?.reserves.some(s => s.kind === "market" && s.cardId === selected.id);
  const canReserveBlind = !!now && blindDecks(view).length > 0 && !isDiscard && !tryEvolution;
  const [pick, setPick] = useState<PkmTokens>(zeroBalls);
  useEffect(() => { setPick(zeroBalls()); }, [view.turnNumber, view.turnPlayerId, view.phase]);
  const takeOpen = canTake && !isDiscard && !tryEvolution && !disable;
  const picked = total(pick);
  const pickReady = picked > 0 && !!now?.takes.some(t => sameBalls(t, pick));
  const canPick = (ball: PkmBall) => takeOpen && !!now?.takes.some(t => fits({ ...pick, [ball]: pick[ball] + 1 }, t));
  const eligibleIds = useMemo(() => new Set([...(now?.captures.map(c => c.cardId) ?? []), ...(now?.evolutions.map(e => e.toId) ?? [])]), [now]);
  const pickCard = (c: PkmCard) => { setPick(zeroBalls()); select(selected?.id === c.id ? null : c); };
  const tapBall = (ball: PkmBall, from?: HTMLElement) => {
    if (!canPick(ball)) return;
    if (from) flyBall(ball, from);
    if (selected) select(null);
    setPick(prev => ({ ...prev, [ball]: prev[ball] + 1 }));
  };

  const primary = isDiscard ? { label: "归还多出的 " + now!.discardCount + " 个球", run: () => open("discard"), type: "discard" }
    : tryEvolution ? { label: "选择进化", run: () => open("evolution"), type: "evolution" }
      : selected && pay ? { label: "捕捉 " + selected.name, run: () => capture(selected.id), type: "capture" }
        : picked ? { label: pickReady ? "确认拿这 " + picked + " 颗球" : "不同色 3 颗，或同色 2 颗", run: () => { if (pickReady) take(pick); }, type: "take", wait: !pickReady }
          : selected && canReserve ? { label: "预订 " + selected.name, run: () => reserve(selected.id), type: "reserve-card" }
            : canReserveBlind && !canTake ? { label: "从牌堆预订", run: () => open("reserve"), type: "reserve-deck" } : null;

  const hint = !net.online ? "连接断开，重连后可以继续。" : net.busy ? "正在等牌桌确认……"
    : isDiscard ? "手里超过 10 颗球，先还掉多出来的。" : tryEvolution ? "回合最后一步：可以免费进化一只伙伴。"
      : selected && !now ? "还没轮到你，可以先看看这张牌。"
        : selected && !pay ? "球和折扣还不够捕捉这张，可以预订它。"
          : now ? (canTake ? "点下方的球拿球，或点一张亮起的牌捕捉。" : "点一张牌捕捉或预订。")
            : "轮到 " + turnName + "，等一下。";
  // Portrait phones scroll the whole page; the landscape and desktop tables are fixed-height, so a leftover page
  // scroll would push them under the party bar after rotating.
  useEffect(() => {
    const fixed = matchMedia("(min-width:700px), (orientation:landscape)");
    const reset = () => {
      if (!fixed.matches) return;
      if (scrollY) scrollTo(0, 0);
      for (let a = document.querySelector(".pkx")?.parentElement; a; a = a.parentElement) if (a.scrollTop) a.scrollTop = 0;
    };
    reset(); fixed.addEventListener("change", reset);
    return () => fixed.removeEventListener("change", reset);
  }, []);
  // On portrait phones the action panel is below the cards, on tablets it may be scrolled away above the trainer board:
  // bring it into view when there is something to confirm.
  const dockRef = useRef<HTMLDivElement>(null);
  const needDock = isDiscard || tryEvolution || picked > 0 || !!selected;
  useEffect(() => {
    if (!needDock || !sideTeamNow() && !matchMedia("(max-width:699px) and (orientation:portrait)").matches) return;
    dockRef.current?.scrollIntoView({ block: "nearest", behavior: motion ? "smooth" : "auto" });
  }, [needDock, selected?.id, isDiscard, tryEvolution]);
  const myBonusAll = me?.bonuses ?? ({ red: 0, blue: 0, black: 0, pink: 0, yellow: 0 } as Record<PkmColor, number>);
  const shortOf = (c: PkmCard): number => {
    if (!now || !me || eligibleIds.has(c.id)) return 0;
    const cost = captureCost(c);
    const colored = COLORS.reduce((n, k) => n + Math.max(0, cost[k] - myBonusAll[k] - me.balls[k]), 0);
    return Math.max(0, colored + cost.master - me.balls.master);
  };
  const myHeld = me?.balls ?? zeroBalls();
  /** 选中一张还捕捉不了的牌时，球库每种颜色还差几颗（已算手里的球、折扣和本次正在拿的球）。 */
  const needOf = (c: PkmBall): number => {
    if (!selected || !me || eligibleIds.has(selected.id) || c === "master") return 0;
    const cost = captureCost(selected);
    return Math.max(0, cost[c] - myBonusAll[c as PkmColor] - me.balls[c] - pick[c]);
  };
  const myBonus = me?.bonuses ?? ({ red: 0, blue: 0, black: 0, pink: 0, yellow: 0 } as Record<PkmColor, number>);

  return <section ref={root} className="pkx" data-testid="pkm-table" data-myturn={!!now} data-fan={view.fan ? (view.fan.mode.mega !== "off" ? 1 : 0) + (view.fan.mode.shop ? 1 : 0) : 0}>
    <header className="pkx-bar">
      <span className="pkx-bar-title"><Ball color="red" size={20}/><b>宝可梦</b><small>房号 {room.code}</small></span>
      <span className="pkx-bar-round">{view.finalRound ? "最后一轮" : "第 " + view.round + " 轮"}
        {left !== null && <output className="pkx-clock" data-low={left <= 15 || undefined}>{left}s</output>}</span>
      {view.fan && fan && <button type="button" className="pkx-more pkx-fan-btn" onClick={() => fan.openTab(view.fan!.mode.mega !== "off" ? "mega" : "shop")} aria-label="扩展桌">扩展</button>}
      <div className="pkx-land-seats" aria-label="训练家与队伍">
        {room.players.map((p, i) => {
          const mine = p.id === room.mySeat;
          const points = view.players.find(v => v.id === p.id)?.score ?? 0;
          return <button type="button" key={p.id} className="pkx-more pkx-land-seat" data-pkx-seat={p.id}
            data-active={view.turnPlayerId === p.id} aria-label={(mine ? "我的队伍" : p.name + " 的队伍") + "，" + points + " 分"}
            onClick={() => showPlayer(p.id)}>{mine ? "我" : i + 1}<b>{points}</b></button>;
        })}
      </div>
      <button type="button" className="pkx-more" onClick={openMore} aria-label="更多"><span aria-hidden="true">⋯ 更多</span></button>
    </header>
    <div className="pkx-players" style={{ "--n": room.players.length } as CSSProperties}>
      {room.players.map(p => {
        const v = view.players.find(x => x.id === p.id);
        return <button type="button" key={p.id} className="pkx-player" data-seat={p.id} data-pkx-seat={p.id} data-active={view.turnPlayerId === p.id}
          data-me={p.id === room.mySeat} data-receiving={beat?.playerId === p.id} onClick={() => showPlayer(p.id)}>
          <img className="pkx-avatar" src={trainerSrc(p.trainer)} alt=""/>
          <span className="pkx-player-name">{p.id === room.mySeat ? "你" : p.name}{!p.connected && !p.bot && <em>暂离</em>}</span>
          {beat?.playerId === p.id && beat.card.points > 0 && <i className="pkx-plus" key={beat.version}>+{beat.card.points - (beat.from?.points ?? 0)}</i>}
          <span className="pkx-player-meta"><b>{v?.score ?? 0}</b><small>分</small>
            <span className="pkx-player-sub">{v?.captured.length ?? 0} 只 · {v ? total(v.balls) : 0} 球</span></span>
        </button>;
      })}
    </div>
    <div className="pkx-turn" data-me={!!now}>{now ? (isDiscard ? "先还球" : tryEvolution ? "你可以进化" : "轮到你了") : "轮到 " + turnName}</div>
    <div className="pkx-board" aria-label="野外的宝可梦">
      {([3, 2, 1] as const).map(stage => <Tier key={stage} stage={stage} view={view} selected={selected} pick={pickCard} eligible={id => eligibleIds.has(id)} short={shortOf}
        deck={canReserveBlind && blindDecks(view).includes(stage) && !disable ? () => open("reserve") : undefined}/>)}
      <div className="pkx-elite">
        {(["rare", "legendary"] as const).map(stage => <Tier key={stage} stage={stage} view={view} selected={selected} pick={pickCard} eligible={id => eligibleIds.has(id)} short={shortOf}/>)}
      </div>
      {view.fan && fan && <FanBoard view={view} mySeat={room.mySeat} fan={fan}/>}
      {me && !sideTeam && <section className="pkx-myboard" data-pkx-team="" aria-label="我的训练家板">
        <header><img className="pkx-avatar pkx-avatar-lg" src={trainerSrc(room.players.find(p => p.id === room.mySeat)?.trainer ?? "ash")} alt=""/><b>我的训练家板</b><small>队伍 {me.captured.length} 只 · 球 {total(me.balls)}/10 · 预订 {me.reservedCount}/3</small></header>
        <div className="pkx-myboard-cols">
          {COLORS.map(c => <button type="button" key={c} className="pkx-mycol" data-color={c} onClick={() => room.mySeat && showPlayer(room.mySeat)}
            aria-label={BALL_NAME[c] + "：永久折扣 " + me.bonuses[c] + "，手里 " + me.balls[c] + " 颗"}>
            <span className="pkx-mycol-head"><Ball color={c}/><b>+{me.bonuses[c]}</b></span>
            <span className="pkx-mycol-held">手里 {me.balls[c]}</span>
            <span className="pkx-mycol-cards">{me.captured.filter(x => x.bonus.color === c).map(x =>
              <img key={x.id} src={cardArtSrc(x.id, x.fanArt)} alt={x.name} title={x.name}/>)}</span>
          </button>)}
          <div className="pkx-mycol pkx-mycol-res" aria-label={"我的预订 " + (view.own?.reserved.length ?? 0) + "/3"}>
            <span className="pkx-mycol-head"><Ball color="master"/><b>留{view.own?.reserved.length ?? 0}/3</b></span>
            <span className="pkx-mycol-held">点牌可捕捉</span>
            <span className="pkx-mycol-cards">{view.own?.reserved.map(c => <button type="button" key={c.id} className="pkx-res-mini" data-eligible={eligibleIds.has(c.id)}
              aria-pressed={selected?.id === c.id} onClick={() => pickCard(c)} aria-label={"已预订：" + c.name}><img src={cardArtSrc(c.id, c.fanArt)} alt=""/></button>)}</span>
          </div>
        </div>
      </section>}
      <section className="pkx-log pkx-log-board" aria-label="战报">
        <h4>战报</h4>
        <ol>{room.notes.length ? [...room.notes].reverse().slice(0, 10).map(n => <li key={n.version}><b>{n.who}</b> {n.text}</li>)
          : <li>刚开局，还没有人行动。</li>}</ol>
      </section>
    </div>
    <div className="pkx-bottom">
      <div className="pkx-bank" data-taking={takeOpen} aria-label="球库">
        {BALLS.map(c => {
          const leftN = view.supply[c] - pick[c];
          return <span key={c} className="pkx-bank-cell"><button type="button" className="pkx-bank-ball" data-color={c} data-picked={pick[c] || undefined}
            disabled={!canPick(c)} onClick={e => tapBall(c, e.currentTarget)} aria-label={BALL_NAME[c] + "，球库剩 " + leftN + (canPick(c) ? "，点一下拿一颗" : "")}>
            <Ball color={c}/><b>{leftN}</b>{!!pick[c] && <i className="pkx-picked">+{pick[c]}</i>}
            {needOf(c) > 0 && <i className="pkx-need" aria-label={"捕捉" + selected!.name + "还差" + needOf(c) + "颗"}>差{needOf(c)}</i>}
          </button><small className="pkx-bank-name">{SHORT_NAME[c]}</small></span>;
        })}
      </div>
      <div className="pkx-mine" aria-label="我手里的球与永久折扣">
        <span className="pkx-mine-label">我手里</span>
        {COLORS.map(c => <span key={c} className="pkx-mine-cell" data-color={c} aria-label={BALL_NAME[c] + "：手里 " + myHeld[c] + " 颗，永久折扣 " + myBonus[c]}>
          <span className="pkx-mine-top"><Ball color={c}/><b data-zero={!myHeld[c] || undefined}>×{myHeld[c]}</b></span>
          <small data-zero={!myBonus[c] || undefined}>折扣+{myBonus[c]}</small>
        </span>)}
        <span className="pkx-mine-cell" data-color="master" aria-label={"大师球：手里 " + myHeld.master + " 颗"}><span className="pkx-mine-top"><Ball color="master"/><b data-zero={!myHeld.master || undefined}>×{myHeld.master}</b></span><small>万能</small></span>
        <span className="pkx-mine-total" data-full={total(myHeld) >= 10 || undefined}>{total(myHeld)}/10</span>
      </div>
      {!sideTeam && !!view.own?.reserved.length && <div className="pkx-reserved" aria-label="我的预订">
        <small>预订</small>
        {view.own.reserved.map(card => <button type="button" key={card.id} className="pkx-res" data-pkm-reserved={card.id}
          aria-pressed={selected?.id === card.id} data-eligible={eligibleIds.has(card.id)} onClick={() => pickCard(card)}>
          <img src={cardArtSrc(card.id, card.fanArt)} alt=""/><span>{card.name}</span></button>)}
      </div>}
      <div className="pkx-dock" aria-label="回合操作" ref={dockRef}>
        <div className="pkx-info" role="status" aria-live="polite">
          {picked ? <span className="pkx-tray"><small>准备拿</small>
            {BALLS.flatMap(c => Array.from({ length: pick[c] }, (_, i) => <button type="button" key={c + i} className="pkx-tray-ball"
              onClick={() => setPick(p => ({ ...p, [c]: Math.max(0, p[c] - 1) }))} aria-label={"放回一颗" + BALL_NAME[c]}><Ball color={c}/></button>))}
            <button type="button" className="pkx-link" onClick={() => setPick(zeroBalls())}>全部放回</button></span>
            : selected ? <span className="pkx-sel"><b>{selected.name}</b>
              {pay ? <><small>要付</small>{total(pay) ? BALLS.map(c => pay[c] ? <Num key={c} color={c} n={pay[c]}/> : null) : <small>不用付球</small>}</>
                : <small>{now && !isDiscard && !tryEvolution ? "还差一点 · " : ""}原价 {BALLS.map(c => captureCost(selected)[c] ? <Num key={c} color={c} n={captureCost(selected)[c]}/> : null)}</small>}</span>
              : <span className="pkx-hint">{flash || hint}</span>}
        </div>
        <div className="pkx-actions">
          {selected && <button type="button" className="pkx-btn pkx-ghost" onClick={() => inspectCard(selected)}
            aria-label={pay ? "查看牌面与支付方式" : "查看牌面与条件"}>详情</button>}
          {primary && <button type="button" className="pkx-btn pkx-go" data-pkm-main={primary.type}
            disabled={disable || ("wait" in primary && !!primary.wait)} onClick={primary.run}>{net.busy ? "提交中…" : primary.label}</button>}
          {!primary && selected && <button type="button" className="pkx-btn pkx-ghost" onClick={() => select(null)}>取消选牌</button>}
        </div>
        {now && !isDiscard && !tryEvolution && (canReserve && primary?.type !== "reserve-card" || canReserveBlind && primary?.type !== "reserve-deck") &&
          <div className="pkx-links">
            {canReserve && primary?.type !== "reserve-card" && <button type="button" className="pkx-link" disabled={disable} onClick={() => reserve(selected!.id)}>预订{selected!.name}</button>}
            {canReserveBlind && primary?.type !== "reserve-deck" && <button type="button" className="pkx-link" disabled={disable} onClick={() => open("reserve")}>从牌堆预订</button>}
          </div>}
        {net.error && <p className="pkx-err" role="alert">{net.error}</p>}
      </div>
      {me && sideTeam && <SideTeam me={me} view={view} trainer={room.players.find(p => p.id === room.mySeat)?.trainer ?? "ash"} inspect={inspectCard}
        selectedId={selected?.id} eligible={id => eligibleIds.has(id)} pick={pickCard}/>}
      <div className="pkx-log" aria-label="最近的行动">
        <h4>最近的行动</h4>
        <ol>{room.notes.length ? [...room.notes].reverse().slice(0, 12).map(n => <li key={n.version}><b>{n.who}</b> {n.text}</li>)
          : <li>刚开局，还没有人行动。</li>}</ol>
      </div>
    </div>
    {beat && <BeatToast key={beat.version} beat={beat} mine={room.mySeat === beat.playerId} who={room.players.find(p => p.id === beat.playerId)?.name ?? "同桌"}/>}
  </section>;
}

export function fanAsCard(e: FanEntry): PkmCard {
  return { id: e.id, fanArt: e.artId, dex: e.dex, name: e.name, points: e.points, bonus: e.bonus, cost: e.cost,
    stage: e.kind === "alternate" ? "legendary" : (e.tier ?? 3), requiresMaster: e.masterCost > 0, evolution: null } as PkmCard;
}
const SHOP_BONUS: Partial<Record<string, string>> = { dex: "图鉴", tm: "选色+1", candy: "选色+1" };
export function FanTile({ e, onPick, eligible, big }: { e: FanEntry; onPick?: () => void; eligible?: boolean; big?: boolean }) {
  return <PkxCard card={fanAsCard(e)} kind={e.kind} eligible={eligible} onPick={onPick} big={big}
    cost={{ ...e.cost, master: e.masterCost }} bonusNote={e.effect ? SHOP_BONUS[e.effect] : undefined}
    costNote={e.effect === "spray" ? "弃两张" : undefined}/>;
}
function FanBoard({ view, mySeat, fan }: { view: PkmGameView; mySeat: string | null; fan: { openEntry: (id: string) => void; openTab: (t: "mega" | "shop" | "guide") => void } }) {
  const f = view.fan!;
  const mine = f.seats.find(s => s.id === mySeat);
  const evolvable = new Set(f.legal?.evolve.map(v => v.toId) ?? []);
  const buyable = new Set(f.legal?.buys.map(v => v.id) ?? []);
  return <>
    {f.mode.mega !== "off" && <section className="pkx-fan-mega" aria-label="超级进化">
      <header className="pkx-fan-head"><b>超级进化</b>
        <span className="pkx-token-pool" aria-label={"公池代币 " + f.tokens + "，我有 " + (mine?.token ? 1 : 0)}>
          {Array.from({ length: f.tokens }, (_, i) => <i key={i} className="pkx-token"/>)}<small>公池 {f.tokens}</small>
          <small className="pkx-token-mine" data-has={!!mine?.token}>我{mine?.token ? "有 1 枚" : "没有"}</small></span>
        {!!f.legal?.takeMega && <button type="button" className="pkx-chip-btn" onClick={() => fan.openTab("mega")}>拿代币</button>}
      </header>
      <div className="pkx-fan-strip">{f.mega.map(e => <FanTile key={e.id} e={e} eligible={evolvable.has(e.id)} onPick={() => fan.openEntry(e.id)}/>)}</div>
    </section>}
    {f.mode.shop && <section className="pkx-fan-shop" aria-label="道具柜台">
      <header className="pkx-fan-head"><b>道具柜台</b><small>{f.ownReserved.length ? "我预订 " + f.ownReserved.length + " 张" : "三阶 · 每阶亮两张"}</small>
        <button type="button" className="pkx-chip-btn" onClick={() => fan.openTab("shop")}>柜台详情</button></header>
      <div className="pkx-fan-strip">{([1, 2, 3] as const).flatMap(t => f.shop[t].map((e, i) => e
        ? <span key={e.id} className="pkx-fan-slot" data-tier={t}><FanTile e={e} eligible={buyable.has(e.id)} onPick={() => fan.openEntry(e.id)}/></span>
        : <span key={t + "-" + i} className="pkx-fan-slot pkx-card pkx-empty">已空</span>))}
        {f.ownReserved.map(e => <span key={e.id} className="pkx-fan-slot" data-own=""><FanTile e={e} eligible={buyable.has(e.id)} onPick={() => fan.openEntry(e.id)}/></span>)}</div>
    </section>}
  </>;
}
