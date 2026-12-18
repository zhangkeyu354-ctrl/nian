import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { PkmBall, PkmCard, PkmGameView, PkmStage, PkmTokens } from "../../../../packages/splendor-pokemon/src/types.ts";
import type { PkmRoomSnapshot } from "../../../../packages/shared/src/pkm-protocol.ts";
import { BallList, BallMark, FieldSketch } from "./PkmArt.tsx";
import { CardTile } from "./pkm-pieces.tsx";
import { BALLS, BALL_NAME, STAGE, blindDecks, costText, fits, sameBalls, total, zeroBalls } from "./pkm-view.ts";
import type { PkmNet } from "./pkm-net.ts";
import type { PkmBeat } from "./pkm-capture.ts";

export type TableOverlay = "take" | "reserve" | "discard" | "evolution";
const fieldStages = [1, 2, 3] as const;

function MarketStage({ stage, view, select, selected, compact }: {
  stage: PkmStage; view: PkmGameView; select: (card: PkmCard) => void; selected: PkmCard | null; compact: boolean;
}) {
  return <section className="pkm-tier" data-compact={compact} data-tier={stage} aria-label={STAGE[stage] + "捕捉区"}>
    <div className="pkm-tier-cap"><h3>{STAGE[stage]}</h3><span aria-label={"牌堆剩" + view.deckCounts[stage] + "张"}>{view.deckCounts[stage]} 张</span></div>
    <div className="pkm-card-grid">{view.market[stage].map((card, i) => <CardTile key={card?.id ?? "slot" + i}
      card={card} stage={stage} selected={!!card && selected?.id === card.id}
      eligible={!!card && (view.legal?.captures.some(c => c.cardId === card.id)
        || view.legal?.evolutions.some(e => e.toId === card.id))}
      open={select}/>)}</div>
  </section>;
}

function BeatRail({ beat, who, mine }: { beat: PkmBeat; who: string; mine: boolean }) {
  return <span className="pkm-beat" data-pkm-beat={beat.from ? "evolve" : "capture"} data-version={beat.version}>
    <span className="pkm-beat-scene" aria-hidden="true">
      {beat.from ? <FieldSketch card={beat.from}/> : <BallMark color="red"/>}
      <span className="pkm-beat-arrow">→</span><FieldSketch card={beat.card}/>
    </span>
    <span className="pkm-beat-label"><b>{mine ? "你" : who}{beat.from ? "的" + beat.from.name + "进化成了" : "捕捉了"}{beat.card.name}</b>
      <small>{beat.from ? (beat.card.fanArt?.startsWith("mg-")?"超级进化 · 已归还代币"+(total(beat.paid)?"及球":""):"新牌入队，未扣球") : "已入队" + (total(beat.paid) ? " · 扣除" : " · 无须付球")}</small>
    </span>
    {total(beat.paid) > 0 && <BallList balls={beat.paid} showLabel={false}/>}
  </span>;
}

export function PkmCaptureTable({ net, room, view, left, selected, select, open, showPlayer, inspectCard, capture, reserve, take, flash, beat }: {
  net: PkmNet; room: PkmRoomSnapshot; view: PkmGameView; left: number | null; selected: PkmCard | null;
  select: (card: PkmCard | null) => void; open: (kind: TableOverlay) => void; showPlayer: (id: string) => void;
  inspectCard: (card: PkmCard) => void; capture: (id: string) => void; reserve: (id: string) => void;
  take: (balls: PkmTokens) => void; flash: string; beat: PkmBeat | null;
}) {
  const [focusStage, setFocusStage] = useState<PkmStage>(1);
  const board = useRef<HTMLDivElement>(null);
  const me = view.players.find(p => p.id === room.mySeat);
  const name = room.players.find(p => p.id === view.turnPlayerId)?.name ?? "同桌";
  const now = view.turnPlayerId === room.mySeat ? view.legal : null;
  const pay = selected && now?.captures.find(c => c.cardId === selected.id)?.payment;
  const canReserve = selected && now?.reserves.some(s => s.kind === "market" && s.cardId === selected.id);
  const canReserveBlind = !!now && blindDecks(view).length > 0;
  const canTake = !!now?.takes.length;
  const disable = net.busy || !net.online;
  const hasMegaChoice=!!view.fan?.legal?.evolve.length;
  const tryEvolution = !!now?.evolutions.length || hasMegaChoice;
  const isDiscard = !!now?.discardCount;
  const [pick, setPick] = useState<PkmTokens>(zeroBalls);
  useEffect(() => { setPick(zeroBalls()); }, [view.turnNumber, view.turnPlayerId, view.phase]);
  const takeOpen = canTake && !isDiscard && !tryEvolution && !disable;
  const picked = total(pick);
  const pickReady = picked > 0 && !!now?.takes.some(t => sameBalls(t, pick));
  const canPick = (ball: PkmBall) => takeOpen && !!now?.takes.some(t => fits({ ...pick, [ball]: pick[ball] + 1 }, t));
  const tapBall = (ball: PkmBall) => {
    if (!canPick(ball)) return;
    if (selected) select(null);
    setPick(prev => ({ ...prev, [ball]: prev[ball] + 1 }));
  };
  const unpick = (ball: PkmBall) => setPick(prev => ({ ...prev, [ball]: Math.max(0, prev[ball] - 1) }));
  const primary = isDiscard ? { label: "归还多出的 " + now!.discardCount + " 个球", run: () => open("discard"), type: "discard" }
    : tryEvolution ? { label: "选择进化", run: () => open("evolution"), type: "evolution" }
      : selected && pay ? { label: "捕捉" + selected.name, run: () => capture(selected.id), type: "capture" }
        : picked ? { label: pickReady ? "确认取这 " + picked + " 颗球" : "再选一下（不同色 3 颗，或同色 2 颗）", run: () => { if (pickReady) take(pick); }, type: "take", wait: !pickReady }
          : selected && canReserve ? { label: "预订" + selected.name, run: () => reserve(selected.id), type: "reserve-card" }
            : canReserveBlind && !canTake ? { label: "从牌堆预订", run: () => open("reserve"), type: "reserve-deck" } : null;
  const allowSide = !!now && !isDiscard && !tryEvolution;
  const heading = now ? (isDiscard ? "手里的球超出上限" : tryEvolution ? "你的进化机会" : "轮到你捕捉") :
    (view.phase === "evolution" ? name + "正在进化" : view.phase === "discard" ? name + "正在还球" : "轮到" + name);
  const choiceText = !net.online ? "连接断开，回来就能继续。" : net.busy ? "正在等牌桌确认……"
    : isDiscard ? "先把手里的球还到十个。"
      : tryEvolution ? (hasMegaChoice?"普通进化免球；超级进化需代币和球。":"选一张伙伴进化，不需要球。") : selected && !now ? "你可以看牌，等自己的回合再操作。"
        : selected && !pay ? "手里的球或折扣还不够。" : now && !primary ? "先点一张你能够捕捉的牌。"
          : now ? (canTake ? "点上方球库里的球来取球，或点一张牌捕捉／预订。" : "点一张牌捕捉或预订。") : "可以先挑下一张想要的牌。";
  return <section className="pkm-table" data-testid="pkm-table">
    <div className="pkm-score-strip" style={{ "--pkm-seats": room.players.length } as CSSProperties} aria-label="训练家与比分">
      {room.players.map(p => <button type="button" className="pkm-score-chip" key={p.id} data-active={view.turnPlayerId === p.id}
        data-receiving={beat?.playerId === p.id} onClick={() => showPlayer(p.id)}>
        <span className="pkm-score-name">{p.name}<small className="pkm-score-sub">{p.id === room.mySeat ? "你" : p.bot ? "练习搭档" : !p.connected ? "暂离" : "同桌"}</small></span>
        <strong className="pkm-score-points">{view.players.find(x => x.id === p.id)?.score ?? 0}<small> 分</small></strong>
      </button>)}
    </div>
    <section className="pkm-turn" data-me={!!now}>
      <h2>{heading}</h2>
      <span className="pkm-turn-badges"><b>{view.finalRound ? "最后一轮" : "第 " + view.round + " 轮"}</b>
        <output className="pkm-meter" aria-label="当前回合剩余时间">{left === null ? "" : left + " 秒"}</output></span>
    </section>
    <nav className="pkm-compact-tiers" aria-label="选择捕捉区">
      {([1, 2, 3, "rare", "legendary"] as const).map(stage => <button type="button" key={stage} className="pkm-btn"
        aria-pressed={focusStage === stage} onClick={() => {
          setFocusStage(stage);
          requestAnimationFrame(() => {
            const scroll = board.current;
            const target = scroll?.querySelector<HTMLElement>('.pkm-tier[data-tier="' + stage + '"]');
            if (scroll && target) scroll.scrollBy(0, target.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 2);
          });
        }}>{STAGE[stage]}</button>)}
    </nav>
    <div ref={board} className="pkm-board-scroll" aria-label="捕捉区，可以上下滑动">
      <div className="pkm-market" aria-label="野外的宝可梦">
        {fieldStages.map(stage => <MarketStage key={stage} stage={stage} view={view} select={select}
          selected={selected} compact={focusStage === stage}/>)}
        <div className="pkm-elite-grid" data-compact={typeof focusStage !== "number"}>
          <MarketStage stage="rare" view={view} select={select} selected={selected} compact={focusStage === "rare"}/>
          <MarketStage stage="legendary" view={view} select={select} selected={selected} compact={focusStage === "legendary"}/>
        </div>
      </div>
    </div>
    <aside className="pkm-side" aria-label="球库与手中持球">
        <section className="pkm-supply-strip" data-taking={takeOpen}><h3>球库{takeOpen && <small>点球拿取</small>}</h3>
          <div className="pkm-bank" aria-label="供应区剩余球">
            {BALLS.map(c => {
              const left = view.supply[c] - pick[c];
              return <button type="button" key={c} className="pkm-bank-item" data-color={c} data-empty={!left}
                data-picked={pick[c] || undefined} disabled={!canPick(c)} onClick={() => tapBall(c)}
                aria-label={BALL_NAME[c] + "，剩 " + left + (canPick(c) ? "，点一下拿一颗" : "")}>
                <BallMark color={c}/><b className="pkm-bank-count">{left}</b>
              </button>;
            })}
          </div></section>
        <div className="pkm-pocket">
          <button type="button" className="pkm-btn pkm-pocket-team" onClick={() => room.mySeat && showPlayer(room.mySeat)}>
            我的队伍 <b>{me?.captured.length ?? 0}</b>
          </button>
          <span className="pkm-pocket-balls" aria-label={"手中有" + (me ? total(me.balls) : 0) + "个球"}><small className="pkm-pocket-balls-label">持球</small><BallList balls={me?.balls ?? {}} none="无球"/></span>
          {!!view.own?.reserved.length && <details className="pkm-pocket-held">
            <summary>预订 {view.own.reserved.length}</summary>
            <div className="pkm-commit-actions">{view.own.reserved.map(card => <button type="button" key={card.id}
              className="pkm-btn" aria-pressed={selected?.id === card.id} onClick={() => select(card)} data-pkm-reserved={card.id}>{card.name}</button>)}</div>
          </details>}
        </div>
    </aside>
    <div className="pkm-action-dock" aria-label="回合操作">
          <div className="pkm-receipt" role="status" aria-live="polite">
            {beat ? <BeatRail key={beat.version} beat={beat} mine={room.mySeat === beat.playerId}
              who={room.players.find(p => p.id === beat.playerId)?.name ?? "同桌"}/>
              : picked ? <span className="pkm-pick-tray" aria-label="准备拿的球"><small>准备拿</small>
                {BALLS.flatMap(c => Array.from({ length: pick[c] }, (_, i) => <button type="button" key={c + i}
                  className="pkm-pick-token" data-color={c} onClick={() => unpick(c)} aria-label={"放回一颗" + BALL_NAME[c]}>
                  <BallMark color={c}/></button>))}
                <small className="pkm-pick-tip">点球可放回</small></span>
              : selected ? <span className="pkm-target-note"><b>{selected.name}</b>
                {pay ? <><small>应付</small><BallList balls={pay} none="不用付球"/></>
                  : <small>{now && !isDiscard && !tryEvolution ? "还不能捕捉 · " : ""}{costText(selected)}</small>}</span>
                : <span className="pkm-turn-prompt">{flash || choiceText}</span>}
          </div>
          {(allowSide || selected || picked > 0) && <div className="pkm-secondary-actions">
            {allowSide && canReserve && primary?.type !== "reserve-card" && <button type="button" className="pkm-btn pkm-link" disabled={disable}
              onClick={() => reserve(selected!.id)}>预订{selected!.name}</button>}
            {allowSide && canReserveBlind && primary?.type !== "reserve-deck" && <button type="button" className="pkm-btn pkm-link" disabled={disable}
              onClick={() => open("reserve")}>从牌堆预订</button>}
            {picked > 0 && <button type="button" className="pkm-btn pkm-link" onClick={() => setPick(zeroBalls())}>全部放回</button>}
            {selected && <button type="button" className="pkm-btn pkm-link" onClick={() => select(null)}>取消选牌</button>}
          </div>}
          <div className="pkm-main-action">
            {primary ? <button type="button" disabled={disable || ("wait" in primary && !!primary.wait)} data-pkm-main={primary.type}
              className="pkm-btn pkm-primary" onClick={primary.run}>
              {net.busy ? "正在提交" : primary.label}
            </button> : <p className="pkm-turn-prompt">{selected || (beat || flash) ? choiceText : " "}</p>}
            {selected && <button type="button" className="pkm-btn pkm-inspect" onClick={() => inspectCard(selected)}
              aria-label={pay ? "查看牌面与支付方式" : "查看牌面与条件"}>详情</button>}
          </div>
          {net.error && <p className="pkm-local-error" role="alert">{net.error}</p>}
          {!net.online && <p className="pkm-local-error" role="status">网络断开，重连后可以继续。</p>}
    </div>
  </section>;
}
