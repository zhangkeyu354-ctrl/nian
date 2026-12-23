/** 传情画意对局：定主题、出题、画、猜、传本子。揭晓在 Reveal.tsx，结算在 Final.tsx。 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ERASER, gameScope, INKS, type GameView } from "../../../../packages/drawing-party/src/index.ts";
import { PASS_MS } from "../../../../packages/drawing-party/src/show.ts";
import { ThemeIcon } from "../drawing/StudioArt.tsx";
import { useTurnAlert } from "../feel/index.ts";
import { Menu, type MenuPage } from "./Menu.tsx";
import { Art, calm, Clock, Face, Leaf, len, Scene, stage, useLeft, useLow, who, type Mood } from "./parts.tsx";
import { Reveal } from "./Reveal.tsx";
import { Final } from "./Final.tsx";
import { buzz, cue } from "./sfx.ts";
import type { Room, TpSnapshot } from "./tp-net.ts";
import { usePad, type Tool } from "./usePad.ts";

export interface GameProps { room: Room; s: TpSnapshot; v: GameView; party: boolean }
export const DRAW_S = 90, GUESS_S = 40, WRITE_S = 60;

export function Top({ room, s, left, total, title, bare, onMenu }: { bare?: boolean; room: Room; s: TpSnapshot; left?: number | null; total?: number; title?: ReactNode; onMenu: () => void }) {
  return (
    <header className="tp-top">
      {left != null ? <Clock left={left} total={total ?? 60} /> : !bare && <span className="tp-code">房间 {s.code}</span>}
      <span className="tp-top-mid">{title}</span>
      {!room.online && <span className="tp-off" role="status">断线了，正在连</span>}
      <span className="tp-actions" /><button type="button" className="tp-chip" onClick={() => { cue("tap"); onMenu(); }}>菜单</button>
    </header>
  );
}
/** 一排头像：谁交了、谁还在忙；箭头是本子传的方向 */
export function Seats({ s, v, busy, arrow }: { s: TpSnapshot; v: GameView; busy?: string; arrow?: boolean }) {
  return (
    <ol className={"tp-seats" + (arrow ? " arrow" : "")} aria-label="玩家">{v.players.map((p, i) => { const done = v.doneIds?.includes(p.id), off = !s.players.find((x) => x.id === p.id)?.connected; return (
      <li key={p.id} className={(p.id === s.me ? "me " : "") + (done ? "done " : "") + (off ? "off" : "")}><Face i={i} /><b>{p.id === s.me ? "我" : p.name}</b><small>{off ? "掉线了" : done ? "交了" : busy ?? ""}</small></li>); })}</ol>
  );
}

export function Game({ room, s, v, party }: GameProps) {
  const [page, setPage] = useState<MenuPage | null>(null), me = who(v.players, s.me ?? ""), host = s.host === s.me, n = v.players.length;
  const ms = useLeft(v.deadline, room.offset), kb = useKeyboard();
  const [root, low] = useLow();
  const live = ["THEME", "PROMPT", "TASK"].includes(v.phase), kind = v.task?.kind;
  useTurnAlert((v.phase === "THEME" && v.myThemeVote === undefined) || (["PROMPT", "TASK"].includes(v.phase) && !v.submitted));

  /* ---------- 传本子：换步的时候演一遍 ---------- */
  const stepKey = v.phase === "TASK" ? v.step : 0, prev = useRef(stepKey), [pass, setPass] = useState(0);
  useLayoutEffect(() => {
    if (stepKey && stepKey !== prev.current && !calm()) { setPass(stepKey); const t = setTimeout(() => setPass(0), PASS_MS); prev.current = stepKey; return () => clearTimeout(t); }
    prev.current = stepKey; setPass(0);
  }, [stepKey]);
  const total = v.phase === "THEME" ? 30 : v.phase === "PROMPT" ? WRITE_S : kind === "drawing" ? DRAW_S : GUESS_S;
  const left = live && ms !== null ? Math.min(total, Math.ceil(ms / 1000)) : null;
  useEffect(() => { if (left && left <= 5 && !v.submitted) cue("tick"); }, [left]);

  const menu = page && <Menu page={page} go={setPage} room={room} s={s} party={party} />;
  const seen = useRef(false); if (live) seen.current = true;
  if (v.phase === "RESULT") return <main className="tp-world tp-game tp-final" data-mood="gold"><Scene mood="gold" /><Top room={room} s={s} onMenu={() => setPage("menu")} /><Final room={room} v={v} host={host} me={me} party={party} />{menu}</main>;
  if (!live && v.phase !== "THEME_RESULT") return <Reveal room={room} s={s} v={v} host={host} me={me} left={ms} fresh={seen.current} onMenu={() => setPage("menu")}>{menu}</Reveal>;
  const mood: Mood = pass ? "hush" : "lamp";
  const busy = v.phase === "PROMPT" ? "在写" : kind === "drawing" ? "在画" : v.phase === "TASK" ? "在猜" : "";
  const last = v.phase === "TASK" && v.step === v.steps, next = last ? "" : v.players[(me + 1) % n]?.name ?? "", from = (me - 1 + n) % n;
  return (
    <main ref={root} className={`tp-world tp-game tp-${v.phase.toLowerCase()}${kind ? " do-" + kind : ""}${kb ? " typing" : ""}${v.submitted ? " sent" : ""}${low}${n > 5 ? " crowd" : ""}`} data-mood={mood} style={{ "--kb": kb + "px" } as CSSProperties}>
      <Scene mood={mood} />
      <Top room={room} s={s} left={left} total={total} title={v.phase === "TASK" ? <Steps v={v} /> : v.theme && v.phase === "PROMPT" ? <span className="tp-tag">主题：{v.theme}</span> : null} onMenu={() => setPage("menu")} />
      {v.phase !== "THEME_RESULT" && <Seats s={s} v={v} busy={busy} arrow={v.phase === "TASK"} />}
      {v.phase === "THEME" && <Theme room={room} v={v} me={me} />}
      {v.phase === "THEME_RESULT" && <div className="tp-theme-won"><span><ThemeIcon index={themeIcon(v.theme)} /></span><h1>{v.theme ?? "自定义"}</h1><p>{v.wordMode === "free" ? "写什么都行" : "可以挑词卡，也可以自己写"}</p></div>}
      {v.phase === "PROMPT" && <Write key="prompt" room={room} s={s} v={v} ms={ms} next={next} />}
      {v.phase === "TASK" && kind === "drawing" && <Draw key={v.task!.id} room={room} s={s} v={v} ms={ms} next={next} />}
      {v.phase === "TASK" && kind === "text" && <Write key={v.task!.id} room={room} s={s} v={v} ms={ms} next={next} wait={pass ? PASS_MS : 0} />}
      {pass > 0 && <Pass me={me} from={from} next={(me + 1) % n} v={v} onSkip={() => setPass(0)} />}
      {menu}
    </main>
  );
}
const Steps = ({ v }: { v: GameView }) => <span className={"tp-steps" + (v.steps > 4 ? " many" : "")} role="img" aria-label={`第 ${v.step} 步，一共 ${v.steps} 步`}>{Array.from({ length: v.steps }, (_, i) => <i key={i} className={i + 1 < v.step ? "done" : i + 1 === v.step ? "now" : ""}>{i % 2 ? "猜" : "画"}</i>)}</span>;
const themeIcon = (t?: string) => (({ 网络: 0, 影视: 0, 成语: 1, 童话与神话: 2, 童话故事: 2, 动漫: 3, 歌名: 4, 歌词: 4, 随机: 5, 自定义: 6, 经典: 7 }) as Record<string, number>)[t ?? "自定义"] ?? 7;

/** 键盘弹出来有多高；只在写字时算 */
function useKeyboard() {
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport; if (!vv) return;
    const read = () => { const h = innerHeight - vv.height, on = document.activeElement?.tagName === "TEXTAREA" && h > 120; setKb(on ? h : 0); if (on) scrollTo(0, 0); };
    vv.addEventListener("resize", read); vv.addEventListener("scroll", read); addEventListener("focusout", read);
    return () => { vv.removeEventListener("resize", read); vv.removeEventListener("scroll", read); removeEventListener("focusout", read); };
  }, []);
  return kb;
}

/** 本子一格一格往下传：左边的人传给我，我传给右边的人 */
function Pass({ me, from, next, v, onSkip }: { me: number; from: number; next: number; v: GameView; onSkip: () => void }) {
  useEffect(() => { cue("pass"); buzz(12); const t = setTimeout(() => { cue("arrive"); buzz([10, 40, 18]); }, 780); return () => clearTimeout(t); }, []);
  const f = (i: number, c: string) => <div className={"tp-pass-who " + c}><Face i={i} /><b>{i === me ? "我" : v.players[i].name}</b></div>;
  return (
    <button type="button" className="tp-pass" aria-label="跳过传本子的动画" onClick={onSkip}>
      <span className="tp-pass-row">{f(from, "from")}{f(me, "mid")}{f(next, "to")}
        <img className="tp-book out" src={stage("book")} alt="" /><img className="tp-book in" src={stage("book")} alt="" /></span>
      <strong>{v.task?.kind === "drawing" ? `${v.players[from].name} 传来一句话` : `${v.players[from].name} 传来一幅画`}</strong>
      <span className="tp-pass-sub">{v.task?.kind === "drawing" ? "把它画出来" : "猜猜画的是什么"}</span>
    </button>
  );
}

function Theme({ room, v, me }: { room: Room; v: GameView; me: number }) {
  const [mine, setMine] = useState<number | undefined>(v.myThemeVote);
  useEffect(() => { setMine(v.myThemeVote); }, [v.myThemeVote]);
  const NOTE: Record<string, string> = { 经典: "什么都有一点", 网络: "影视、游戏、热梗", 成语: "四个字最难画", 童话与神话: "妖怪和公主", 动漫: "作品和角色", 随机: "交给运气", 自定义: "自己定，最疯" };
  const list = (v.themes ?? []).map((t, i) => [t, i] as const).sort((a, b) => Number(b[0] === "经典") - Number(a[0] === "经典"));
  return (
    <>
      <div className="tp-say"><h1>这局画什么</h1><p>{mine === undefined ? "选一本，票最多的当主题" : `选好了，等大家（${v.completed}/${v.players.length}）`}</p></div>
      <div className="tp-main tp-covers">{list.map(([t, i], k) => (
        <button type="button" key={t} className={mine === i ? "on" : mine !== undefined ? "dim" : ""} style={{ "--k": k, "--c": ["#e6a52d", "#ed5368", "#25a78c", "#a658c7", "#4576dc", "#d6408f", "#45a9bf"][k % 7] } as CSSProperties} aria-pressed={mine === i} disabled={mine !== undefined || me < 0 || !room.online}
          onClick={() => { cue("card"); buzz(10); setMine(i); void room.act({ type: "THEME_VOTE", theme: i }).then((ok) => { if (!ok) setMine(undefined); }); }}><ThemeIcon index={themeIcon(t)} /><strong>{t}</strong><small>{NOTE[t]}</small></button>))}</div>
    </>
  );
}

const draftKey = (s: TpSnapshot, v: GameView) => `tp:write:${s.code}:${v.id}:${v.phase}:${v.step}`;
const readDraft = (k: string) => { try { return sessionStorage.getItem(k) ?? ""; } catch { return ""; } };
/** 写字：开头的题目，或者看图猜 */
function Write({ room, s, v, ms, next, wait = 0 }: { room: Room; s: TpSnapshot; v: GameView; ms: number | null; next: string; wait?: number }) {
  const key = draftKey(s, v), guess = v.phase === "TASK", [text, setText] = useState(() => readDraft(key)), box = useRef<HTMLTextAreaElement>(null), n = [...text.trim()].length;
  const src = useMemo(() => v.task?.source.drawing, [v.task?.id]), blank = guess && !src?.strokes.length, [again, setAgain] = useState(0);
  useEffect(() => { try { sessionStorage.setItem(key, text); } catch {} }, [text]);
  const [sending, setSending] = useState(false), ok = !!n && n <= 40 && !v.submitted && !sending;
  const send = async (t = text) => { if (!t.trim() || sending || v.submitted) return; setSending(true); cue("submit"); buzz([14, 40, 22]); box.current?.blur(); await room.act({ type: "TEXT", text: [...t.trim()].slice(0, 40).join("") }); setSending(false); };
  // 时间快到了，写了一半的也算数
  const auto = useRef(false);
  useEffect(() => { if (ms !== null && ms < 1300 && ms > 0 && !auto.current && n && !v.submitted) { auto.current = true; void send(); } }, [ms]);
  const sheet = (
    <label className={"tp-note l" + Math.max(1, len(text))}><textarea ref={box} value={text} maxLength={60} enterKeyHint="done" autoComplete="off" readOnly={v.submitted} aria-label={guess ? "写下你的猜测" : "给朋友写个题目"} placeholder={guess ? "大胆猜，跑偏才好玩" : "例如：骑着恐龙去上班"}
      onChange={(e) => setText(e.target.value.replace(/\n/g, ""))} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229) { e.preventDefault(); if (ok) void send(); } }} />
      <span className={"tp-count" + (n > 40 ? " over" : "")}>{n}/40</span></label>
  );
  const foot = v.submitted ? <Sent room={room} v={v} next={next} /> : <button type="button" className="tp-go" disabled={!ok || !room.online} onClick={() => void send()}>{n > 40 ? "太长了，最多 40 字" : guess ? "就猜这个" : `写好了，传给 ${next}`}</button>;
  if (guess) return (
    <>
      <div className="tp-say"><h1>{blank ? "这页是空的" : "画的是什么"}</h1><p>{blank ? "对方没来得及画，瞎编一句吧" : "只有你看得到这幅画"}</p></div>
      <div className="tp-main"><Leaf ratio={v.paperAspect ?? 4 / 3}><Art key={again} d={src} play={!blank} delay={again ? 0 : wait} />{!blank && <button type="button" className="tp-chip tp-again" onClick={() => { cue("paper"); setAgain((x) => x + 1); }}>看 TA 怎么画的</button>}</Leaf></div>
      <div className="tp-dock">{sheet}{foot}</div>
    </>
  );
  return (
    <>
      <div className="tp-say"><h1>{v.theme ? `写一个「${v.theme}」题目` : "写一句给朋友画"}</h1><p>越有画面越好玩</p></div>
      <div className="tp-main"><Leaf ratio={4 / 3} lined>{sheet}</Leaf></div>
      <div className="tp-dock">
        {!v.submitted && !!v.wordOffers?.length && <div className="tp-cards">
          <p>没主意就挑一张<button type="button" className="tp-chip" disabled={!v.wordRerolls || room.pending} onClick={() => { cue("page"); void room.act({ type: "WORD_REROLL" }); }}>{v.wordRerolls ? `换一组（剩 ${v.wordRerolls} 次）` : "换完了"}</button></p>
          <div>{v.wordOffers.map((w, i) => <button type="button" key={w.id} className={text === w.text ? "on" : ""} style={{ "--k": i } as CSSProperties} aria-pressed={text === w.text} onClick={() => { cue("card"); buzz(8); setText(w.text); }}><b className={"l" + len(w.text)}>{w.text}</b></button>)}</div>
        </div>}
        {foot}
      </div>
    </>
  );
}
/** 交了以后：还差谁，想改可以拿回来 */
function Sent({ room, v, next }: { room: Room; v: GameView; next: string }) {
  const wait = v.players.filter((p) => !v.doneIds?.includes(p.id)).map((p) => p.name);
  return (
    <div className="tp-sent"><p><b>{next ? `收好了，等会儿传给 ${next}` : "收好了，交齐就揭晓"}</b><span>还差 {wait.length > 3 ? `${wait.slice(0, 2).join("、")} 等 ${wait.length} 人` : wait.join("、")}</span></p>
      <button type="button" className="tp-second" disabled={room.pending} onClick={() => { cue("back"); void room.act({ type: "REVISE" }); }}>拿回来改</button></div>
  );
}

const TOOL = "tp:tool";
const NAMES = ["黑", "红", "黄", "绿", "蓝", "紫", "橙", "青", "玫红", "草绿", "肤色", "棕"];
function Draw({ room, s, v, ms, next }: { room: Room; s: TpSnapshot; v: GameView; ms: number | null; next: string }) {
  const [tool, setTool] = useState<Tool>(() => { try { const t = JSON.parse(sessionStorage.getItem(TOOL) ?? ""); if (t.color >= 0 && t.color < ERASER && t.size >= 0 && t.size < 4) return t; } catch {} return { color: 0, size: 1 }; });
  const last = useRef(tool.color === ERASER ? 0 : tool.color), [sure, setSure] = useState(false), [sending, setSending] = useState(false);
  const pick = (t: Tool) => { setTool(t); setSure(false); if (t.color !== ERASER) last.current = t.color; try { sessionStorage.setItem(TOOL, JSON.stringify(t.color === ERASER ? { ...t, color: last.current } : t)); } catch {} };
  const word = v.task!.source.missing ? "对方没来得及出题，随便画" : v.task!.source.text ?? "";
  const scope = gameScope(v), pad = usePad({ room, scope, docKey: `tp2:${v.task!.id}:${s.me}`, drawing: v.drawing, aspect: v.paperAspect ?? 4 / 3, on: !v.submitted && !sending, tool });
  const send = async () => { if (sending || v.submitted) return; setSending(true); await pad.settle(); cue("submit"); buzz([14, 40, 22]); await room.act({ type: "SUBMIT" }); setSending(false); };
  const auto = useRef(false);
  useEffect(() => { if (ms !== null && ms < 1300 && ms > 0 && !auto.current && pad.strokes && !v.submitted) { auto.current = true; void send(); } }, [ms]);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 2600); return () => clearTimeout(t); }, [sure]);
  const color = (c: number) => { cue(c === ERASER ? "eraser" : "pencil", c); buzz(8); pick({ ...tool, color: c }); };
  const keys = useRef((_: KeyboardEvent) => {});
  keys.current = (e) => {
    if (v.submitted || document.querySelector(".tp-drawer")) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === "z" || k === "y")) { e.preventDefault(); if (k === "y" || e.shiftKey) pad.redo(); else pad.undo(); }
    else if (e.ctrlKey || e.metaKey || e.altKey) return;
    else if (k === "e") color(tool.color === ERASER ? last.current : ERASER);
    else if (k === "[" || k === "]") pick({ ...tool, size: Math.max(0, Math.min(3, tool.size + (k === "]" ? 1 : -1))) });
    else if (/^[0-9]$/.test(k)) color((Number(k) + 9) % 10);
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, []);
  const rub = tool.color === ERASER;
  return (
    <>
      <div className="tp-word"><small>画出</small><strong className={"l" + len(word)}>{word}</strong></div>
      <div className="tp-main"><Leaf ratio={v.paperAspect ?? 4 / 3} className={rub ? "rub" : ""}>
        <canvas ref={pad.canvas} className="tp-pad" aria-label="画纸" {...pad.on} /><div ref={pad.ring} className="tp-ring" style={{ opacity: 0 }} aria-hidden="true" />
        {!pad.strokes && !v.submitted && <p className="tp-hint" aria-hidden="true">在这里画</p>}
        {v.submitted && <span className="tp-stamp">收好了</span>}
      </Leaf></div>
      <div className="tp-dock">
        {v.submitted ? <Sent room={room} v={v} next={next} /> : <>
          <div className="tp-case">
            <div className="tp-pencils" role="radiogroup" aria-label="颜色">{INKS.slice(0, ERASER).map((c, i) => <button type="button" key={c} role="radio" aria-checked={tool.color === i} aria-label={NAMES[i]} className={tool.color === i ? "on" : ""} onClick={() => color(i)}><img src={stage("pencil-" + i)} alt="" draggable={false} /></button>)}</div>
            <div className="tp-tools" style={{ "--ink": rub ? "#fff" : INKS[tool.color] } as CSSProperties}>
              <button type="button" className={"tp-eraser" + (rub ? " on" : "")} aria-pressed={rub} aria-label="橡皮" onClick={() => color(rub ? last.current : ERASER)}><img src={stage("eraser")} alt="" draggable={false} /></button>
              <span className="tp-sizes" role="radiogroup" aria-label="粗细">{[6, 11, 18, 27].map((d, i) => <button type="button" key={d} role="radio" aria-checked={tool.size === i} aria-label={["细", "中", "粗", "特粗"][i]} onClick={() => { cue("tap"); buzz(5); pick({ ...tool, size: i }); }}><i style={{ width: d, height: d }} /></button>)}</span>
              <button type="button" disabled={!pad.strokes} onClick={pad.undo}><Icon d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />撤销</button>
              <button type="button" disabled={!pad.canRedo} onClick={pad.redo}><Icon d="m15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3" />重做</button>
              <button type="button" className={sure ? "sure" : ""} disabled={!pad.strokes} onClick={() => { if (sure) { pad.clear(); setSure(false); } else { cue("tap"); setSure(true); } }}><Icon d="M4 7h16M6 7l1 13h10l1-13M9 7V4h6v3" />{sure ? "确定？" : "清空"}</button>
            </div>
          </div>
          <button type="button" className="tp-go" disabled={!pad.strokes || sending || !room.online} onClick={() => void send()}>{sending ? "正在收好" : pad.strokes ? `画好了，传给 ${next}` : "先画几笔"}</button>
        </>}
      </div>
    </>
  );
}
const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
