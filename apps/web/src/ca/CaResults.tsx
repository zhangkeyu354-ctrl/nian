import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CARD_TEXT, FAMILY_TEXT } from "../../../../packages/shared/src/ca/scoring-reference.ts";
import { ANIMALS, HABITATS, type CaView, type Cell, type Habitat, type Score } from "../../../../packages/shared/src/ca/types.ts";
import { AnimalIcon, Cone, ParkArt, fauna, ink, lands } from "./ca-art.tsx";
import { marginDetail, observeWildlife, parts, standings, strongest } from "./ca-score-story.ts";
import "./ca-result.css";

type Props = {
  view: CaView;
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
    const best = Math.max(...HABITATS.map(h => score.corridors[h]));
    const types = HABITATS.filter(h => score.corridors[h] === best);
    return "连片拿下 " + top.points + " 分，" + types.map(h => lands[h]).join("、") +
      (types.length === 1 ? "最长，连了 " : "都连了 ") + best + " 块。";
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

function ScoreDetail({ score, board, view, name, map }: {
  score: Score; board: Cell[] | undefined; view: CaView; name: string; map: Props["map"];
}) {
  const totals = parts(score);
  const isFamily = view.mode === "family";
  return <div className="ca-result-detail">
    <div className="ca-result-explain">
      <section className="ca-result-wildlife" aria-label="动物计分">
        <div className="ca-result-subhead"><h3>动物</h3><strong>{totals.wildlife} <small>分</small></strong></div>
        {isFamily && <p className="ca-result-rule ca-result-family">{FAMILY_TEXT}</p>}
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
                {!isFamily && <p className="ca-result-rule"><span>{view.cards[a]} 卡</span> {CARD_TEXT[a][view.cards[a]]}</p>}
              </div>
              <strong>{score.wildlife[a]} <small>分</small></strong>
            </li>;
          })}
        </ul>
      </section>
      <section className="ca-result-land" aria-label="栖息地和自然标记计分">
        <div className="ca-result-subhead"><h3>栖息地</h3><strong>{totals.corridors + totals.majorities} <small>分</small></strong></div>
        <p className="ca-result-rule ca-result-map-hint">
          每种地形只算最大的连片，每块 1 分。点地形，看看那片地连到了哪里。
          {isFamily && !view.familyMajority && " 本局不算多数奖励。"}
        </p>
        <div className="ca-result-land-list">
          <div className="ca-result-land-label" aria-hidden="true"><span>地形</span><span>连片</span><span>多数</span><span /></div>
          {HABITATS.map(h => {
            const n = score.corridors[h];
            const bonus = score.majorities[h];
            return <button key={h} type="button" className="ca-result-terrain"
              aria-label={"在" + name + "的地图上查看" + lands[h] + "：最大连片 " + n + " 块、" + n + " 分；多数奖励 " + bonus + " 分"}
              onClick={() => map(score.seatId, h)}>
              <span><i aria-hidden="true" style={{ background: ink[h] }} /><b>{lands[h]}</b></span>
              <span><b>{n}</b><small> 分</small></span>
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

export function Results({ view, name, replay, host, party, pending, map, motion, lastPlay }: Props) {
  const rows = standings(view);
  const prefersReduced = useSyncExternalStore(watchMotion, reducedMotion, () => true);
  const [done, setDone] = useState(!motion);
  const revealHeading = useRef<HTMLHeadingElement>(null);
  const skipButton = useRef<HTMLButtonElement>(null);
  const revealing = !done && motion && !prefersReduced && rows.length > 0;
  useEffect(() => {
    if (done || !rows.length) return;
    if (!motion || prefersReduced) {
      setDone(true);
      return;
    }
    const timer = window.setTimeout(() => {
      if (skipButton.current === document.activeElement) revealHeading.current?.focus({ preventScroll: true });
      setDone(true);
    }, 740);
    return () => window.clearTimeout(timer);
  }, [done, motion, prefersReduced, rows.length]);
  if (!rows.length) return <main className="ca-result ca-chronicle"><p role="status">等待服务器发来最终得分。</p></main>;
  const story = describeOutcome(rows, name, view);
  return <main className="ca-result ca-chronicle" data-ca-reveal={revealing || undefined}>
    <header className="ca-result-hero">
      <ParkArt className="ca-chronicle-art" />
      <div>
        <small className="ca-result-kicker">保护地战报 · {view.mode === "family" ? "家庭玩法" : "标准玩法"}</small>
        <h1>{story.title}</h1>
        <p className="ca-result-recap">{story.recap}</p>
        <p className="ca-result-opening">{story.story}</p>
      </div>
    </header>
    <div className="ca-result-label">
      <div>
        <h2 ref={revealHeading} tabIndex={-1}>{rows.length === 1 ? "最终得分" : "最终名次"}</h2><small>展开一行，看得分的来处</small>
        {lastPlay?.trim() && <p className="ca-result-last"><b>最后一手：</b>{lastPlay}</p>}
      </div>
      {revealing && <button type="button" className="ca-result-skip" ref={skipButton} onClick={() => {
        setDone(true);
        revealHeading.current?.focus({ preventScroll: true });
      }}>跳过揭晓</button>}
    </div>
    <div className="ca-score-list">
      {rows.map(row => {
        const { score } = row;
        const champion = row.winner && rows.length > 1;
        const top = strongest(score);
        const label = name(score.seatId);
        return <details key={score.seatId} data-champion={champion || undefined}>
          <summary>
            <span className="ca-result-rank">{rows.length === 1 ? "单人" : (row.tied ? "并列 " : "第 ") + row.rank + " 名"}</span>
            <span className="ca-result-person"><b>{label}</b>
              <small>{champion ? "优胜 · " : ""}{top.label}{top.keys.length > 1 ? "各" : ""} {top.points} 分</small>
            </span>
            <strong className="ca-result-score">{score.total} <small>分</small></strong>
            <Chevron />
          </summary>
          <ScoreDetail score={score} board={view.players.find(p => p.seatId === score.seatId)?.board}
            view={view} name={label} map={map} />
        </details>;
      })}
    </div>
    {rows.length > 1 && <p className="ca-result-tie">总分相同，凭剩余自然标记判胜；仍相同就共享第一。其他同分并列显示。</p>}
    <footer className="ca-result-footer">
      {party ? <p>{host ? "可从上方派对栏返回，或从派对栏让同一批人再来一局。" : "可从上方派对栏返回，或等房主在派对栏开启下一局。"}</p>
        : host ? <button type="button" className="ca-primary" disabled={pending} onClick={replay}>
          {pending ? "正在返回候场" : "再来一局"}
        </button>
          : <p>等待房主开启下一局。你可以先翻看地图和明细。</p>}
    </footer>
  </main>;
}
