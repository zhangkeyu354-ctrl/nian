import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { CARD_TEXT, CA_MODE_LABELS, GROUPED_SCORING_TEXT } from "../../../../packages/shared/src/ca/scoring-reference.ts";
import { ANIMALS, HABITATS, type CaView, type Cell, type Habitat, type Score } from "../../../../packages/shared/src/ca/types.ts";
import {caScenario,scenarioTitle} from "../../../../packages/shared/src/ca/scenario-catalog.ts";
import {MyScenarioRecord,ScenarioChecks} from "./CaScenarioUi.tsx";
import { AnimalIcon, Cone, ParkArt, fauna, ink, lands } from "./ca-art.tsx";
import { corridorCredit, describeLandmark, marginDetail, observeWildlife, parts, standings, strongest } from "./ca-score-story.ts";
import { CaBoardMiniature } from "./CaBoardMiniature.tsx";
import { settlementLedger } from "./ca-settlement-ledger.ts";
import "./ca-result.css";

type Props = {
  view: CaView;
  mySeatId?: string | null;
  openAchievements?: () => void;
  name: (id: string) => string;
  replay: () => void;
  host: boolean;
  party: boolean;
  pending: boolean;
  map: (id: string, land?: Habitat) => void;
  motion: boolean;
  lastPlay?: string;
};

const motionQuery = "(prefers-reduced-motion: reduce)";
function reducedMotion() {
  return typeof matchMedia === "function" && matchMedia(motionQuery).matches;
}
function watchMotion(onChange: () => void) {
  if (typeof matchMedia !== "function") return () => {};
  const setting = matchMedia(motionQuery);
  if (typeof setting.addEventListener === "function") {
    setting.addEventListener("change", onChange);
    return () => setting.removeEventListener("change", onChange);
  }
  setting.addListener(onChange);
  return () => setting.removeListener(onChange);
}

function Chevron({ right = false }: { right?: boolean }) {
  return <svg className="ca-result-chevron" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
    <path d={right ? "m6 3 5 5-5 5" : "m3 6 5 5 5-5"} fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

function Scorebook({ score, withLandmarks }: { score: Score; withLandmarks: boolean }) {
  const ledger = settlementLedger(score, withLandmarks);
  return <span className="ca-result-book" data-ca-scorebook>
    <span className="ca-result-book-cells">
      {ledger.cells.map(cell => <span key={cell.key} data-ca-score-kind={cell.key} data-ca-score-value={cell.value}>
        <small>{cell.label}</small><b>{cell.value}</b>
      </span>)}
    </span>
    <small className="ca-result-habitat-note">
      栖息地：实连 {ledger.physical}{ledger.majority !== 0 && <> · 多数 {signed(ledger.majority)}</>}
      {ledger.virtual !== 0 && <> · 地标计入 {signed(ledger.virtual)}</>}
    </small>
    {ledger.difference !== 0 && <small className="ca-result-score-remainder" data-ca-score-value={ledger.difference}>
      未列明差额 {signed(ledger.difference)}
    </small>}
  </span>;
}

const signed=(points:number)=>points > 0 ? "+" + points : String(points);

function describeSource(score: Score) {
  const top = strongest(score);
  if (top.keys.length > 1) return top.label + "各拿 " + top.points + " 分，并列最高。";
  if (top.keys[0] === "wildlife") {
    const best = Math.max(...ANIMALS.map(a => score.wildlife[a]));
    const animals = ANIMALS.filter(a => score.wildlife[a] === best);
    return "动物拿下 " + top.points + " 分，" +
      (animals.length === 1 ? fauna[animals[0]] + "贡献最大（" + best + " 分）。" : animals.map(a => fauna[a]).join("、") + "各得 " + best + " 分。");
  }
  if (top.keys[0] === "corridors") {
    const virtual = corridorCredit(score);
    const best = Math.max(...HABITATS.map(h => score.corridors[h]));
    const types = HABITATS.filter(h => score.corridors[h] === best);
    return "连片拿下 " + top.points + " 分" + (virtual ? "（含地标加成 " + virtual + " 分）" : "") + "，" +
      types.map(h => lands[h]).join("、") + (types.length === 1 ? "最长，连了 " : "都连了 ") + best + " 块。";
  }
  return top.label + "拿下 " + top.points + " 分，是这局最大的得分项。";
}

function describeOutcome(rows: ReturnType<typeof standings>, name: Props["name"], view: CaView) {
  const lead = rows.filter(x => x.winner).map(x => x.score);
  const others = rows.filter(x => !x.winner).map(x => x.score);
  const first = lead[0] ?? rows[0].score;
  const otherSame = others.some(s => s.total === first.total);
  if (rows.length === 1) {
    const turns = view.players.find(p => p.seatId === first.seatId)?.turns;
    return { title: "单人探访完成", recap: (turns === undefined ? "" : turns + " 回合 · ") + "总分 " + first.total, story: describeSource(first) };
  }
  if (!lead.length) {
    return { title: "探访完成", recap: "最终得分", story: describeSource(first) };
  }
  if (lead.length > 1) {
    const sources = [...new Set(lead.map(s => strongest(s).label))];
    return {
      title: lead.length + " 人并列获胜",
      recap: "同为 " + first.total + " 分，同剩 " + first.nature + " 枚自然标记。",
      story: sources.length === 1
        ? "获胜者都从" + sources[0] + "拿分最多。"
        : "获胜者各自的最高得分项：" + sources.join("；") + "。",
    };
  }
  return {
    title: name(first.seatId) + "获胜",
    recap: otherSame
      ? "总分同为 " + first.total + "，凭 " + first.nature + " 枚自然标记胜出。"
      : first.total + " 分" + (others[0] ? " · 领先 " + (first.total - others[0].total) + " 分" : ""),
    story: describeSource(first) + marginDetail(first, others),
  };
}

function LandmarkDetails({ score, board }: { score: Score; board: Cell[] | undefined }) {
  const entries = score.landmarks;
  return <section className="ca-result-landmarks" aria-label="地标分项">
    <div className="ca-result-subhead">
      <div className="ca-result-landmark-name"><h3>地标奖励</h3>{entries && <small>{entries.length} 座地标</small>}</div>
      {entries && <strong>{entries.reduce((n, entry) => n + entry.points, 0)} <small>分</small></strong>}
    </div>
    {entries ? entries.length > 0
      ? <>
        {entries.some(entry => entry.corridorBonus) && <p className="ca-result-landmark-note">每座地标占一块地。标记为「计入连片」的分已经包含在栖息地分里。</p>}
        <ul className="ca-result-landmark-list">
          {entries.map(entry => {
            const { title, detail } = describeLandmark(board, entry, lands[entry.habitat], a => fauna[a]);
            const virtual = entry.corridorBonus?.points;
            return <li key={entry.cardId} data-landmark-score={entry.cardId}>
              <i aria-hidden="true" style={{ background: ink[entry.habitat] }} />
              <div className="ca-result-landmark-copy"><b>{title}</b><p>{detail}</p></div>
              <div className="ca-result-landmark-score" data-virtual={virtual !== undefined || undefined}>
                <strong>{virtual !== undefined ? (virtual > 0 ? "+" : "") + virtual : entry.points} <small>分</small></strong>
                <span>{virtual !== undefined ? "计入连片" : "计入地标"}</span>
              </div>
            </li>;
          })}
        </ul>
      </>
      : <p className="ca-result-landmark-note">这局没有建成地标，依旧按动物、栖息地和自然标记结算。</p>
      : <p className="ca-result-landmark-note">还没有收到这座保护地的地标分项。</p>}
  </section>;
}

function ScoreDetail({ score, board, view, name, map }: {
  score: Score; board: Cell[] | undefined; view: CaView; name: string; map: Props["map"];
}) {
  const totals = parts(score);
  const scenarioResult=view.scenarioResults?.find(s=>s.seatId===score.seatId);
  const groupedText = view.mode === "standard" ? null : GROUPED_SCORING_TEXT[view.mode];
  const hasLandmarks = !!view.landmarks || score.landmarks !== undefined || score.corridorBonuses !== undefined;
  return <div className="ca-result-detail">
    {scenarioResult&&<ScenarioChecks result={scenarioResult}/>}
    {hasLandmarks && <LandmarkDetails score={score} board={board} />}
    <div className="ca-result-explain">
      <section className="ca-result-wildlife" aria-label="动物计分">
        <div className="ca-result-subhead"><h3>动物</h3><strong>{totals.wildlife} <small>分</small></strong></div>
        {groupedText && <p className="ca-result-rule ca-result-family">{groupedText}</p>}
        <ul className="ca-result-observations">
          {ANIMALS.map(a => {
            const clue = board ? observeWildlife(board, a, view.cards[a], view.mode) : null;
            return <li className="ca-result-animal" key={a}>
              <AnimalIcon animal={a} />
              <div>
                <div className="ca-result-animal-name">
                  <b>{fauna[a]}</b>{clue && <small>{clue.count} 只</small>}
                </div>
                <p>{clue?.clue ?? "此座位没有完整的地图记录。"}</p>
                {!groupedText && <p className="ca-result-rule"><span>{view.cards[a]} 卡</span> {CARD_TEXT[a][view.cards[a]]}</p>}
              </div>
              <strong>{score.wildlife[a]} <small>分</small></strong>
            </li>;
          })}
        </ul>
      </section>
      <section className="ca-result-land" aria-label="栖息地和自然标记计分">
        <div className="ca-result-subhead"><h3>栖息地</h3><strong>{totals.corridors + totals.majorities} <small>分</small></strong></div>
        <p className="ca-result-rule ca-result-map-hint">
          {hasLandmarks ? "实际最大连片每块 1 分。点地形看地图，地标加成只用来计分，不是新增地块。" :
            "每种地形只算最大的连片，每块 1 分。点地形，看看那片地连到了哪里。"}
          {groupedText && !view.familyMajority && " 本局不算多数奖励。"}
        </p>
        <div className="ca-result-land-list" data-landmarks={hasLandmarks || undefined}>
          <div className="ca-result-land-label" aria-hidden="true">
            <span>地形</span><span>{hasLandmarks ? "实连" : "连片"}</span>
            {hasLandmarks && <span>地标加分</span>}<span>多数</span><span />
          </div>
          {HABITATS.map(h => {
            const n = score.corridors[h];
            const bonus = score.majorities[h];
            const virtual = score.corridorBonuses?.[h] ?? 0;
            return <button key={h} type="button" className="ca-result-terrain"
              aria-label={"在" + name + "的地图上查看" + lands[h] + "：最大连片 " + n + " 块、" + n + " 分" +
                (hasLandmarks ? "；地标加分 " + virtual + " 分，只用于计分" : "") + "；多数奖励 " + bonus + " 分"}
              onClick={() => map(score.seatId, h)}>
              <span><i aria-hidden="true" style={{ background: ink[h] }} /><b>{lands[h]}</b></span>
              <span><b>{n}</b><small>{hasLandmarks ? " 块" : " 分"}</small></span>
              {hasLandmarks && <span className="ca-result-corridor-credit" data-plus={virtual > 0 || undefined}>
                <b>{virtual > 0 ? "+" : ""}{virtual}</b><small> 分</small>
              </span>}
              <span data-plus={bonus > 0 || undefined}><b>{bonus > 0 ? "+" : ""}{bonus}</b><small> 分</small></span>
              <Chevron right />
            </button>;
          })}
        </div>
        <div className="ca-result-cones">
          <svg viewBox="0 0 24 26" width="22" height="24" aria-hidden="true"><Cone /></svg>
          <p><b>剩余自然标记</b><small>{score.nature} 枚，每枚 1 分</small></p><strong>{score.nature} <small>分</small></strong>
        </div>
        <button className="ca-result-map" type="button" onClick={() => map(score.seatId)}>
          查看完整地图 <Chevron right />
        </button>
      </section>
    </div>
  </div>;
}

export function Results({ view, mySeatId, name, replay, host, party, pending, map, motion, lastPlay, openAchievements }: Props) {
  const rows = standings(view);
  const scenario=caScenario(view.scenarioId);
  const challenge=view.scenarioResults?.find(r=>r.seatId===mySeatId);
  const challengeScore=challenge&&rows.find(r=>r.score.seatId===challenge.seatId)?.score.total;
  const mine = rows.length > 1 && mySeatId ? rows.find(row => row.score.seatId === mySeatId) : undefined;
  const myRank = mine ? (mine.tied ? "你并列第 " : "你第 ") + mine.rank + " 名" : "";
  const personalDetailId = useId();
  const personalDetail = useRef<HTMLDetailsElement>(null);
  const prefersReduced = useSyncExternalStore(watchMotion, reducedMotion, () => true);
  const [done, setDone] = useState(!motion);
  const revealHeading = useRef<HTMLHeadingElement>(null);
  const skipButton = useRef<HTMLButtonElement>(null);
  const revealing = !done && motion && !prefersReduced && rows.length > 0;
  // 逐项揭晓：从最后一名往上，每行先亮动物、栖息地、松果，再数出总分；第一名最后出场
  const ROW_GAP = 820;
  const revealAt = (index: number) => Math.max(0, rows.length - 1 - index) * ROW_GAP;
  const revealTotal = Math.min(5200, (rows.length - 1) * ROW_GAP + 1700);
  useEffect(() => {
    if (!revealing) return;
    const frames: number[] = [], timers: number[] = [];
    const list = Array.from(document.querySelectorAll<HTMLElement>(".ca-chronicle .ca-score-list > details"));
    list.forEach((row, index) => {
      const total = row.querySelector<HTMLElement>("[data-ca-score-total]");
      const text = total?.firstChild;
      const goal = Number(total?.dataset.caScoreTotal);
      if (!total || !text || text.nodeType !== Node.TEXT_NODE || !Number.isFinite(goal)) return;
      const original = text.textContent;
      text.textContent = "0";
      timers.push(window.setTimeout(() => {
        const began = performance.now(), span = 560;
        const tick = (now: number) => {
          const t = Math.min(1, (now - began) / span), eased = 1 - Math.pow(1 - t, 3);
          text.textContent = String(Math.round(goal * eased));
          if (t < 1) frames.push(requestAnimationFrame(tick)); else text.textContent = original;
        };
        frames.push(requestAnimationFrame(tick));
      }, revealAt(index) + 760));
      timers.push(window.setTimeout(() => { text.textContent = original; }, revealTotal + 50));
    });
    return () => {
      frames.forEach(cancelAnimationFrame); timers.forEach(clearTimeout);
      list.forEach(row => { const total = row.querySelector<HTMLElement>("[data-ca-score-total]"); const text = total?.firstChild;
        if (total && text && text.nodeType === Node.TEXT_NODE) text.textContent = total.dataset.caScoreTotal ?? ""; });
    };
  }, [revealing]);
  useEffect(() => {
    if (done || !rows.length) return;
    if (!motion || prefersReduced) {
      setDone(true);
      return;
    }
    const timer = window.setTimeout(() => {
      if (skipButton.current === document.activeElement) revealHeading.current?.focus({ preventScroll: true });
      setDone(true);
    }, revealTotal);
    return () => window.clearTimeout(timer);
  }, [done, motion, prefersReduced, rows.length]);
  if (!rows.length) return <main className="ca-result ca-chronicle"><p role="status">等待服务器发来最终得分。</p></main>;
  const story = describeOutcome(rows, name, view);
  function showMyDetail() {
    const detail = personalDetail.current;
    const summary = detail?.querySelector("summary");
    if (!detail || !summary) return;
    detail.open = true;
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: "start", inline: "nearest", behavior: motion && !prefersReduced ? "smooth" : "instant" });
  }
  return <main className="ca-result ca-chronicle" data-ca-reveal={revealing || undefined}>
    <div className="ca-result-lead">
      <header className="ca-result-hero">
        <ParkArt className="ca-chronicle-art" />
        <div>
          <small className="ca-result-kicker">
            保护地战报 · {scenario?scenarioTitle(scenario):CA_MODE_LABELS[view.mode]}{!scenario&&view.landmarks ? " · 地标" : ""}
          </small>
          <h1>{story.title}</h1>
          <p className="ca-result-recap">{story.recap}</p>
          <p className="ca-result-opening">{story.story}</p>
        </div>
      </header>
      {mine && <button type="button" className="ca-result-self" data-ca-self-score=""
        aria-controls={personalDetailId} onClick={showMyDetail}>
        <span className="ca-result-self-standing">
          {myRank}<span aria-hidden="true"> · </span><strong>{mine.score.total} 分</strong>
        </span>
        <span className="ca-result-self-action">查看我的明细 <Chevron right /></span>
      </button>}
    </div>
    {scenario&&challenge&&typeof challengeScore==="number"&&<MyScenarioRecord key={scenario.id} id={scenario.id} passed={challenge.passed} points={challengeScore}/>}
    <div className="ca-result-label">
      <div>
        <h2 ref={revealHeading} tabIndex={-1}>{rows.length === 1 ? "最终得分" : "最终名次"}</h2><small>点开一行，查看计分明细</small>
        {lastPlay?.trim() && <p className="ca-result-last"><b>最后一手：</b>{lastPlay}</p>}
      </div>
      {revealing && <button type="button" className="ca-result-skip" ref={skipButton} onClick={() => {
        setDone(true);
        revealHeading.current?.focus({ preventScroll: true });
      }}>跳过揭晓</button>}
    </div>
    <div className="ca-score-list">
      {rows.map((row, rowIndex) => {
        const { score } = row;
        const champion = row.winner && rows.length > 1;
        const label = name(score.seatId);
        const board = view.players.find(p => p.seatId === score.seatId)?.board;
        const passed = view.scenarioResults?.some(r => r.seatId === score.seatId && r.passed);
        const isMine = score.seatId === mine?.score.seatId;
        return <details key={score.seatId} data-champion={champion || undefined}
          style={{ "--ca-row-at": revealAt(rowIndex) + "ms" } as React.CSSProperties}
          ref={isMine ? personalDetail : undefined} id={isMine ? personalDetailId : undefined}
          data-ca-self-detail={isMine || undefined}>
          <summary>
            {board?.length ? <span className="ca-result-thumb" data-ca-result-map>
              <CaBoardMiniature board={board} label={label + "的保护地地图，" + board.length + "块地"} />
            </span> : <span className="ca-result-thumb ca-result-thumb-empty">无地图</span>}
            <span className="ca-result-person"><b>{label}</b>
              <small>{rows.length === 1 ? "单人" : (row.tied ? "并列 " : "第 ") + row.rank + " 名"}
                {champion && " · 优胜"}{passed && " · 剧本通过"}</small>
            </span>
            <strong className="ca-result-score" data-ca-score-total={score.total}>{score.total} <small>分</small></strong>
            <Chevron />
            <Scorebook score={score} withLandmarks={!!view.landmarks} />
          </summary>
          <ScoreDetail score={score} board={board}
            view={view} name={label} map={map} />
        </details>;
      })}
    </div>
    {rows.length > 1 && <p className="ca-result-tie">总分相同，凭剩余自然标记判胜；仍相同就共享第一。其他同分并列显示。</p>}
    {openAchievements&&<button className="ca-achievement-brief" type="button" onClick={openAchievements}>查看本局普通成就 <Chevron right /></button>}
    <footer className="ca-result-footer">
      {party ? <p>{host ? "可从上方房间顶栏返回，或从房间顶栏让同一批人再来一局。" : "可从上方房间顶栏返回，或等房主在房间顶栏开启下一局。"}</p>
        : host ? <button type="button" className="ca-primary" disabled={pending} onClick={replay}>
          {pending ? "正在返回候场" : "再来一局"}
        </button>
          : <p>等待房主开启下一局。你可以先翻看地图和明细。</p>}
    </footer>
  </main>;
}
