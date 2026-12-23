/** 指认的演出，以及换阶段的大字幕。时长在 packages/crime-scene/src/show.ts，服务器的反杀倒计时按同一份时长往后推。 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ACCUSE_MS, VERDICT_AT } from "../../../../packages/crime-scene/src/show.ts";
import { Fx } from "../dd/fx.ts";
import { Card, Face, calm, cardRect, flyIn, stage } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";
import { isWrong, type LogEntry, type Snapshot } from "./types.ts";

/** 有人指认时先把桌面停在指认前，演完再放出新局面；刷新回来的旧指认不重演 */
export function useStaged(s: Snapshot) {
  const [held, setHeld] = useState<Snapshot | null>(null), [queue, setQueue] = useState<LogEntry[]>([]);
  const last = useRef(s);
  const old = last.current.view?.log, log = s.view?.log;
  const fresh = !calm() && last.current !== s && old && log && old[0]?.at === log[0]?.at ? log.slice(old.length).filter((e) => e.guess) : [];
  const before = last.current;
  useLayoutEffect(() => {
    if (last.current === s) return;
    last.current = s;
    if (fresh.length) { setHeld((h) => h ?? before); setQueue((q) => [...q, ...fresh]); }
    else if (!s.view) { setHeld(null); setQueue([]); }
  }, [s]);
  const next = () => setQueue((q) => { const r = q.slice(1); if (!r.length) setHeld(null); return r; });
  return { shown: s.view ? held ?? (fresh.length ? before : s) : s, show: queue[0] ?? null, next };
}

export function AccuseShow({ entry, name, me, onVerdict, onDone }: { entry: LogEntry; name: (seat: number) => string; me: number; onVerdict: (right: boolean) => void; onDone: () => void }) {
  const g = entry.guess!, wrong = isWrong(entry), who = entry.seat ?? -1;
  const [step, setStep] = useState(0), clue = useRef<HTMLDivElement>(null), means = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const done = useRef(onDone); done.current = onDone;
  useLayoutEffect(() => { flyIn(clue.current, cardRect(g.owner, g.clue), { ms: 620, delay: 1150, turn: -14 }); flyIn(means.current, cardRect(g.owner, g.means), { ms: 620, delay: 1330, turn: 14 }); }, []);
  useEffect(() => {
    const fx = canvas.current && new Fx(canvas.current), t: ReturnType<typeof setTimeout>[] = [], at = (ms: number, f: () => void) => t.push(setTimeout(f, ms));
    cue("lampOff"); at(330, () => { setStep(1); cue("badge"); if (who === me) buzz([30, 40, 60]); });
    at(1150, () => { setStep(2); cue("paper"); }); at(1900, () => { setStep(3); cue("string"); });
    at(2050, () => cue("heart")); at(2560, () => cue("heart"));
    at(VERDICT_AT, () => {
      setStep(4); cue(wrong ? "wrong" : "right"); onVerdict(!wrong); if (who === me || g.owner === me) buzz(wrong ? 90 : [30, 50, 30, 50, 80]);
      const c = canvas.current; if (!fx || !c) return;
      const x = c.clientWidth / 2, y = c.clientHeight * 0.5;
      if (wrong) { fx.ring(x, y, 240, "#ff5a43"); fx.burst("dust", x, y, { count: 26, colors: ["#c9b8a0", "#7d6d5b"], speed: 260, size: 8, life: 1100 }); }
      else { fx.ring(x, y, 320, "#ffe2a0"); fx.burst("star", x, y, { count: 46, colors: ["#ffd977", "#fff4d6", "#ff8a5c"], speed: 640, size: 12, life: 1500 }); fx.burst("paper", x, y, { count: 46, colors: ["#f3e6c8", "#d9a441", "#c8402f", "#6aa9d8"], speed: 720, size: 9, life: 2100 }); }
    });
    at(ACCUSE_MS, () => done.current());
    return () => { t.forEach(clearTimeout); fx?.stop(); };
  }, []);
  return <div className={`cs-show s${step} ${step > 3 ? (wrong ? "wrong" : "right") : ""}`} role="status" aria-label={`${name(who)} 指认 ${name(g.owner)}：${g.clue} 加 ${g.means}${step > 3 ? (wrong ? "，错了" : "，正确") : ""}`} onClick={() => { if (step > 0) onDone(); }}>
    <canvas ref={canvas} aria-hidden="true" />
    <div className="cs-show-in">
      <p className="cs-show-who"><Face seat={who} name={name(who)} /><b>{who === me ? "你" : name(who)}</b> 亮出徽章</p>
      <div className="cs-badge">{wrong ? <><img src={stage("badge")} className="half a" alt="" /><img src={stage("badge")} className="half b" alt="" /></> : <img src={stage("badge")} alt="" />}</div>
      <p className="cs-show-at">指认 <b>{g.owner === me ? "你" : name(g.owner)}</b> 是凶手</p>
      <div className="cs-show-cards">
        <div ref={means}><Card name={g.means} kind="means" /></div>
        <svg viewBox="0 0 100 40" aria-hidden="true"><path d="M2 12 Q50 44 98 12" pathLength="1" /></svg>
        <div ref={clue}><Card name={g.clue} kind="clue" /></div>
        <strong className="cs-verdict">{wrong ? "错！" : "正确"}</strong>
      </div>
      <p className="cs-show-end">{wrong ? `${who === me ? "你" : name(who)}的徽章用掉了` : "真相找到了！"}</p>
    </div>
    <small className="cs-show-skip">点一下跳过</small>
  </div>;
}

export interface Curtain { key: string; title: string; sub?: string; tone?: string }
export function CurtainText({ c }: { c: Curtain }) { return <div key={c.key} className={"cs-curtain " + (c.tone ?? "")} role="status"><b>{c.title}</b>{c.sub && <span>{c.sub}</span>}</div>; }
