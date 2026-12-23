import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { onVoiceLevels } from "../voice/levels.ts";
import { haptic, toast } from "../feel/index.ts";
import { canNote, dayMs, WE_ROLE_NAMES, WE_ROLE_TEXT, WE_TABLE, WE_TOKEN_NAMES, type WeLine, type WeRole, type WeSnapshot, type WeToken } from "../../../../packages/werewords/src/protocol.ts";
import { Hills, House, RoleArt, TableCard } from "./Art.tsx";
import type { Net, WeInput } from "./net.ts";
import { calm, Scene, type SceneKind } from "./Scenes.tsx";
import { Result } from "./Result.tsx";
import { Btn, deny, hop } from "./Btn.tsx";
import { cue } from "./sfx.ts";
import { Rules, SoundButton, Sheet } from "./Werewords.tsx";

const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
const plain = (s: string) => s.normalize("NFKC").replace(/[\p{P}\p{Z}\s]/gu, "").toLowerCase();
const COLS = (n: number) => n <= 4 ? n : n <= 6 ? 3 : n <= 8 ? 4 : n <= 10 ? 5 : n <= 12 ? 6 : 7;
/** 双人局：三张牌，桌上扣着一张 */
const german = (s: WeSnapshot) => duel(s) && s.settings.duo === "de";
const duel = (s: WeSnapshot) => s.seats.length === 2;
const as = (s: WeSnapshot) => s.secret?.copied?.role ?? s.secret?.role;
const SCENES: Partial<Record<WeSnapshot["phase"], SceneKind>> = { word: "night", day: "dawn", hunt: "hunt", vote: "dusk" };

export function Table({ net, snap: s, party, host }: { net: Net; snap: WeSnapshot; party: boolean; host: boolean }) {
  const [now, setNow] = useState(net.now), [rules, setRules] = useState(false), [peek, setPeek] = useState(false), [menu, setMenu] = useState(false);
  const [pick, setPick] = useState<string | null>(null), [line, setLine] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setInterval(() => setNow(net.now()), 250); return () => clearInterval(t); }, []);
  useEffect(() => { setPick(null); setLine(null); setPeek(false); }, [s.phase]);
  const name = (id: string | null) => id === WE_TABLE ? "桌上那张牌" : s.players.find((p) => p.id === id)?.name ?? "离开的人";
  const mayor = s.mySeat === s.mayor, left = s.deadline === null ? null : s.deadline - now, seated = !!s.secret;
  const lead = s.phase === "day" && left !== null && left > dayMs(s.settings);
  // 转场那几秒不算在倒计时里
  const waiting = left !== null && ((s.phase === "vote" && left > 60_000) || (s.phase === "hunt" && left > (s.wolves.length > 1 ? 30_000 : 20_000)));
  // 一次只送一个动作：连点同一个只算一次，点了别的排在后面
  const sending = useRef<string | null>(null), last = useRef<Promise<unknown>>(Promise.resolve());
  const act = (a: WeInput): Promise<boolean> => {
    const key = JSON.stringify(a);
    if (sending.current === key) return Promise.resolve(false);
    sending.current = key;
    const run = last.current.then(() => net.act(a)).then((e) => {
      if (e) deny(e);
      else if (a.type === "VOTE" || a.type === "COPY") { cue("stamp"); haptic("success"); }
      else if (a.type === "HUNT") { cue("claw"); haptic("success"); }
      else if (a.type === "READY") cue("on");
      return !e;
    }).finally(() => { if (sending.current === key) sending.current = null; });
    last.current = run.catch(() => {});
    return run;
  };
  // 每次阶段变化：天色换掉，横幅报一声
  const [banner, setBanner] = useState(""), [scene, setScene] = useState<SceneKind | null>(null);
  const flash = (text: string, ms = 1700) => { setBanner(text); setTimeout(() => setBanner((b) => b === text ? "" : b), calm() ? 900 : ms); };
  const seen = useRef<string | null>(null);
  useEffect(() => {
    const first = seen.current === null; seen.current = s.phase;
    if (first && s.phase !== "word") return;
    cue(s.phase === "word" ? "night" : s.phase === "night" ? "flip" : s.phase === "day" ? "dawn" : s.phase === "hunt" ? "correct" : s.phase === "vote" ? "dusk" : "flip");
    setScene(SCENES[s.phase] ?? null); setSays({});
    if (s.phase === "night") flash("各自睁眼", 1400);
  }, [s.phase]);
  const sec = left === null ? 0 : Math.ceil(left / 1000);
  useEffect(() => { if (s.phase !== "finished" && s.phase !== "word" && sec > 0 && sec <= 10) cue("tick"); }, [sec]);
  useEffect(() => { if (s.phase === "day" && sec === 30) flash("还剩 30 秒"); }, [sec]);
  useEffect(() => { if (s.phase === "day" && s.stock.yesno === 6) flash("标记只剩 6 枚"); }, [s.stock.yesno]);
  // 村长给标记：从钟楼飞到提问人的屋顶
  const [bubbles, setBubbles] = useState<Record<string, { token: WeToken; key: number }>>({});
  const [says, setSays] = useState<Record<string, { text: string; n: number }>>({});
  const known = useRef<Map<number, WeToken | null> | null>(null);
  useEffect(() => {
    const before = known.current; known.current = new Map(s.lines.map((l) => [l.n, l.answer]));
    if (!before) return;
    for (const l of s.lines) {
      if (l.kind === "ask" && !before.has(l.n) && !l.answer) cue("ask");
      if (l.kind === "say" && !before.has(l.n)) { cue("pop"); setSays((x) => ({ ...x, [l.by]: { text: l.text, n: l.n } })); setTimeout(() => setSays((x) => { if (x[l.by]?.n !== l.n) return x; const { [l.by]: _, ...rest } = x; return rest; }), 3600); }
      if (!l.answer || before.get(l.n) === l.answer) continue;
      cue(l.answer); if (l.by === s.mySeat) haptic("turn");
      const show = () => { const key = Date.now(); setBubbles((b) => ({ ...b, [l.by]: { token: l.answer!, key } })); setTimeout(() => setBubbles((b) => { if (b[l.by]?.key !== key) return b; const { [l.by]: _, ...rest } = b; return rest; }), 3200); };
      const from = root.current?.querySelector(`[data-seat="${s.mayor}"]`), to = root.current?.querySelector(`[data-seat="${l.by}"]`);
      if (!from || !to || calm()) { show(); continue; }
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), o = root.current!.getBoundingClientRect(), chip = document.createElement("i");
      chip.className = "we-fly"; chip.dataset.token = l.answer; chip.textContent = WE_TOKEN_NAMES[l.answer];
      root.current!.append(chip);
      const x0 = a.x + a.width / 2 - o.x, y0 = a.y + 12 - o.y, x1 = b.x + b.width / 2 - o.x, y1 = b.y + 12 - o.y;
      const at = (x: number, y: number, k: number) => `translate(${x}px,${y}px) translate(-50%,-50%) scale(${k})`;
      chip.animate([{ transform: at(x0, y0, 0.3) }, { transform: at((x0 + x1) / 2, Math.min(y0, y1) - 46, 1.25), offset: 0.55 }, { transform: at(x1, y1, 1) }], { duration: 460, easing: "cubic-bezier(.3,.1,.3,1)" }).finished.catch(() => {}).then(() => { chip.remove(); show(); });
    }
  }, [s.lines]);
  const farWas = useRef(s.farUsed);
  useEffect(() => { if (s.farUsed && !farWas.current) { cue("far"); flash("差远了，换个方向", 1900); } farWas.current = s.farUsed; }, [s.farUsed]);
  const votedWas = useRef(0), votes = s.voted.length + s.huntDone.length;
  useEffect(() => { if (votes > votedWas.current) cue("vote"); votedWas.current = votes; }, [votes]);
  // 房间里开着语音时，谁说话谁家的屋子动
  useEffect(() => onVoiceLevels((levels) => {
    for (const p of s.players) root.current?.querySelector<HTMLElement>(`[data-seat="${p.id}"]`)?.style.setProperty("--talk", String(Math.min(1, levels[p.name] ?? 0)));
  }), [s.players]);

  if (s.phase === "finished" && s.outcome) return <Result net={net} snap={s} party={party} host={host} />;

  const wolf = as(s) === "werewolf" || (s.phase === "hunt" && !!s.mySeat && s.wolves.includes(s.mySeat)), peeking = s.phase === "word" && s.secret?.role === "doppel" && !s.secret.copied;
  const choosing = s.phase === "vote" ? seated && !s.myPick && !german(s) : s.phase === "hunt" ? wolf && !s.myPick : s.phase === "day" ? mayor : peeking;
  const canPick = (id: string) => choosing && id !== s.mySeat && !(s.phase === "day" && id === WE_TABLE) && !(s.phase === "hunt" && s.wolves.includes(id));
  const queue = s.lines.filter((l) => l.kind === "ask" && !l.answer);
  const sky = s.phase === "word" || s.phase === "night" ? "night" : s.phase === "hunt" ? "blood" : s.phase === "vote" ? "dusk" : left !== null && left < dayMs(s.settings) / 4 ? "gold" : "day";
  const travel = left === null ? 1 : s.phase === "day" ? 1 - Math.min(1, left / dayMs(s.settings)) : 0.7;
  const tap = (id: string) => { cue("pick"); if (s.phase === "day") { const q = queue.find((l) => l.by === id); setLine(q?.n ?? null); setPick(q ? null : id); } else setPick(id === pick ? null : id); };
  // 点不了的屋子：该选人时说清为什么，平时只是敲敲门
  const why = (id: string) => s.phase === "vote" && seated && !german(s) ? s.myPick ? "已经投了，不能改" : id === s.mySeat ? "不能投自己" : "" : s.phase === "hunt" && wolf ? s.myPick ? "已经指认了，不能改" : id === s.mySeat ? "不能指认自己" : s.wolves.includes(id) ? "他也是狼人" : "" : peeking && id === s.mySeat ? "不能偷看自己" : "";
  const spots = duel(s) ? [...s.seats, WE_TABLE] : s.seats;
  return <div className="we-table" ref={root} data-sky={sky} data-phase={s.phase} data-testid={"we-" + s.phase} data-hot={(sec > 0 && sec <= 10 && s.phase !== "word" && s.phase !== "night") || undefined} style={{ "--go": travel } as CSSProperties}>
    <header className="we-bar">
      {seated ? <button className="we-me" data-testid="we-peek" onClick={() => setPeek(true)}>{mayor ? <RoleArt role="mayor" /> : <span className="we-q" aria-hidden="true">?</span>}<span>{mayor ? "你是村长" : "我的身份"}<small>点开看</small></span></button> : <span className="we-me">旁观中</span>}
      <time className="we-clock" data-hot={sec <= 10 || undefined} aria-label="剩余时间">{lead ? "准备" : waiting ? "" : left === null ? "" : mmss(left)}</time>
      <button className="we-btn small" onClick={() => setMenu(true)}>菜单</button>
    </header>
    <section className="we-village" aria-label="村子">
      <div className="we-orb" aria-hidden="true" /><Hills />
      <ul data-cols={COLS(spots.length)} style={{ "--cols": COLS(spots.length) } as CSSProperties} data-many={spots.length > 6 || undefined} data-tiers={spots.length > 4 || undefined} data-crowd={spots.length > 12 || undefined}>{spots.map((id, i) => {
        const table = id === WE_TABLE, p = s.players.find((x) => x.id === id), away = !table && !p?.online, bub = bubbles[id], waiting = s.phase === "day" && queue.some((l) => l.by === id), can = canPick(id);
        const lit = s.phase === "night" ? !s.ready.includes(id) : s.phase !== "word" || id === s.mayor;
        const note = table ? "没人拿" : away ? "离线" : s.phase === "hunt" && s.wolves.includes(id) ? "狼人" : id === s.mayor ? s.elders.includes(id) ? "村长、长老" : "村长" : s.elders.includes(id) && s.phase !== "vote" ? "长老" : s.phase === "vote" && s.voted.includes(id) ? "" : s.phase === "night" && s.ready.includes(id) ? "睡了" : id === s.mySeat ? "我" : "";
        return <li key={id}><button type="button" data-seat={id} data-lit={lit || undefined} data-can={can || undefined} data-mine={((s.phase === "vote" || s.phase === "hunt") && s.myPick === id) || undefined} data-on={(pick === id || (choosing && s.phase === "day" && line === null && !pick && queue[0]?.by === id) || (s.phase === "day" && mayor && line !== null && s.lines.find((l) => l.n === line)?.by === id)) || undefined} data-wolf={(s.phase === "hunt" && s.wolves.includes(id)) || undefined} data-off={away || undefined} aria-disabled={!can} aria-label={name(id) + (note ? "，" + note : "")} onClick={(e) => { if (can) return tap(id); const no = why(id); if (no) deny(no, e.currentTarget); else { cue("knock"); hop(e.currentTarget.querySelector(".we-house-art")); } }}>
          <span className="pop" data-react={bub?.token} data-key={bub?.key}>{table ? <TableCard /> : <House i={i} mayor={id === s.mayor} />}{says[id] && <q className="we-bubble" key={says[id].n} data-side={i % COLS(spots.length) === 0 ? "l" : i % COLS(spots.length) === COLS(spots.length) - 1 ? "r" : undefined}>{says[id].text}</q>}{bub ? <i className="we-chip" data-token={bub.token} key={bub.key}>{WE_TOKEN_NAMES[bub.token]}</i> : waiting ? <i className="we-hand">提问</i> : s.phase === "vote" && s.voted.includes(id) ? <i className="we-hand voted">投好了</i> : null}</span>
          <b>{name(id)}</b><small>{note}</small>
        </button></li>;
      })}</ul>
      {banner && <div className="we-banner" role="status"><b>{banner}</b></div>}
    </section>
    {s.phase === "word" || s.phase === "night" ? <Night s={s} name={name} act={act} pick={pick} />
      : s.phase === "day" ? <Day s={s} name={name} act={act} mayor={mayor} seated={seated} queue={queue} pick={pick} line={line} setLine={(n) => { setLine(n); setPick(null); }} clear={() => { setLine(null); setPick(null); }} />
        : <Judge s={s} name={name} act={act} mayor={mayor} seated={seated} pick={pick} now={now} />}
    {scene && <Scene key={scene} kind={scene} title={scene === "night" ? "天黑了" : scene === "dawn" ? "天亮了" : scene === "hunt" ? "猜中了！" : "没人猜中"} word={scene === "hunt" || scene === "dusk" ? s.word : null} sub={scene === "night" ? `${name(s.mayor)} 是这局的村长` : scene === "dawn" ? "快问村长" : scene === "hunt" ? `${name(s.guesser)} 说出来了` : s.endedBy === "tokens" ? "标记用完了" : "时间到了"} />}
    {peek && s.secret && <Sheet title="我的身份" onClose={() => setPeek(false)}><Secret s={s} name={name} /><button className="we-btn main" onClick={() => setPeek(false)}>收起来</button></Sheet>}
    {/* 菜单一直在页面里：「解散房间」会放进来，关掉就卸载的话它会掉到页面底下 */}
    <Sheet open={menu} title="菜单" onClose={() => setMenu(false)}>
      <button className="we-btn" onClick={() => { setMenu(false); setRules(true); }}>怎么玩</button><SoundButton />
      {host && <Abort onYes={() => { setMenu(false); void act({ type: "ABORT" }); }} />}
      {!party && <a className="we-btn" href="/">回大厅（座位会留着）</a>}<span className="we-room-tools" />
    </Sheet>
    {rules && <Rules onClose={() => setRules(false)} />}
  </div>;
}
function Abort({ onYes }: { onYes: () => void }) {
  const [sure, setSure] = useState(false);
  return <button className="we-btn danger" onClick={() => sure ? onYes() : setSure(true)}>{sure ? "再点一次：这局作废，没有输赢" : "这局作废"}</button>;
}
type Act = (a: WeInput) => Promise<boolean>;
type Names = (id: string | null) => string;

/** 本人的身份和夜里得到的消息 */
function Secret({ s, name }: { s: WeSnapshot; name: Names }) {
  const x = s.secret!, me = as(s)!, facts: ReactNode[] = [];
  const list = (ids: string[]) => ids.map(name).join("、");
  if (x.copied) facts.push(<p key="c">{WE_ROLE_TEXT[x.copied.role]}</p>);
  if (x.word) facts.push(<p className="we-word" key="w"><small>这局的词</small><b data-testid="we-word">{x.word}</b></p>);
  if (x.hint) facts.push(<p className="we-word" key="h"><small>每个字的拼音首字母</small><b data-testid="we-hint">{x.hint.join(" ")}</b></p>);
  if (x.wolves) facts.push(<p key="v">{me === "minion" ? <>狼人是：<b>{list(x.wolves)}</b></> : x.wolves.length ? <>其他狼人：<b>{list(x.wolves)}</b></> : "只有你一只狼人"}</p>);
  if (x.pals) facts.push(<p key="p">另一名{WE_ROLE_NAMES[me]}：<b>{list(x.pals)}</b></p>);
  if (x.pending) facts.push(<p key="n">这局有分身怪，天黑以后再告诉你同伴是谁。</p>);
  if (x.known) facts.push(<p key="k">{x.known.length ? x.known.map((k) => <span key={k.id}><b>{name(k.id)}</b> 是{WE_ROLE_NAMES[k.role]}　</span>) : "这局没有你要认的人"}</p>);
  if (x.masons?.length) facts.push(<p key="m">其他石匠：<b>{list(x.masons)}</b></p>);
  if (me === "apprentice" && s.phase !== "word") facts.push(<p key="a">{x.inherits ? <>村长是{WE_ROLE_NAMES[x.inherits]}，由你接替。狼人会来找你，不找村长。</> : "村长不是先知，也不是算命师。这局你不知道词。"}</p>);
  if (x.tapped) facts.push(<p key="t">你拍了 <b>{name(x.tapped)}</b></p>);
  for (const t of x.tappedBy) facts.push(<p key={"b" + t.id}>{t.side === "left" ? "左" : "右"}边的 <b>{name(t.id)}</b> 夜里拍了你一下：他是夜行怪，是好人。</p>);
  return <div className="we-secret" data-role={me}>
    <div className="we-secret-top"><RoleArt role={x.role} /><div><h3>{WE_ROLE_NAMES[x.role]}{s.mayor === s.mySeat && <em>兼村长</em>}</h3><p>{x.copied ? <>你偷看了 <b>{name(x.copied.id)}</b>。他是{WE_ROLE_NAMES[x.copied.role]}，你也变成了<b>{WE_ROLE_NAMES[x.copied.role]}</b>。</> : WE_ROLE_TEXT[x.role]}</p></div></div>
    {facts}
  </div>;
}

function Night({ s, name, act, pick }: { s: WeSnapshot; name: Names; act: Act; pick: string | null }) {
  const [open, setOpen] = useState(false);
  const x = s.secret, mayor = s.mySeat === s.mayor;
  if (!x) return <section className="we-stage"><p className="we-status">天还没亮，村里的人正在各自看牌。</p></section>;
  if (s.phase === "word" && x.role === "doppel" && !x.copied) return <section className="we-stage we-peeking">
    <RoleArt role="doppel" />
    <p className="we-status">你是分身怪{mayor && "，也是村长"}。点一栋屋子，偷看他的牌<small>看完你就变成和他一样的身份，不能反悔。{mayor && "看完再选词。"}</small></p>
    <Btn className="we-btn main wide" data-testid="we-copy" off={!pick && "先点一栋屋子"} houses onTap={() => act({ type: "COPY", target: pick! })}>{pick ? `偷看 ${name(pick)} 的牌` : "先点一栋屋子"}</Btn>
  </section>;
  if (s.candidates) return <section className="we-stage">
    <p className="we-status">你是村长。选一个词让大家猜，别念出来。<small>你的暗身份：{x.copied ? `分身怪，变成了${WE_ROLE_NAMES[x.copied.role]}` : WE_ROLE_NAMES[x.role]}{x.wolves?.length ? `，${as(s) === "minion" ? "狼人" : "同伴"}是${x.wolves.map(name).join("、")}` : ""}</small></p>
    <div className="we-words">{s.candidates.map((w, i) => <Btn key={w} data-testid="we-candidate" style={{ "--i": i } as CSSProperties} onTap={() => { cue("stamp"); return act({ type: "PICK_WORD", index: i }); }}>{w}</Btn>)}</div>
  </section>;
  const thing = s.phase === "word" && x.neighbours && !x.tapped;
  const done = s.phase === "night" && s.myTurnDone;
  return <section className="we-stage">
    <p className="we-status">{s.phase === "word" ? thing ? "你是夜行怪，去拍一下邻居" : mayor ? "词选好了，等其他人" : `${name(s.mayor)} 是这局的村长${s.wordPicked ? "" : "，正在选词"}` : done ? `等其他人看完牌（${s.ready.length}/${s.seats.length}）` : x.mustClue ? "你是狼人，挑词里的一个字公开给大家" : "看清楚，记住，别让旁边的人看到"}</p>
    <button type="button" className="we-flip" data-open={open || undefined} data-testid="we-card" aria-pressed={open} onClick={() => { cue("flip"); setOpen(!open); }}>
      <span className="back"><i aria-hidden="true">?</i><b>点开看你的身份</b></span>
      <span className="face">{open && <Secret s={s} name={name} />}</span>
    </button>
    {thing ? <div className="we-actions two"><Btn className="we-btn main" onTap={() => { cue("knock"); return act({ type: "TAP", side: "left" }); }}>拍左边的 {name(x.neighbours!.left)}</Btn><Btn className="we-btn main" onTap={() => { cue("knock"); return act({ type: "TAP", side: "right" }); }}>拍右边的 {name(x.neighbours!.right)}</Btn></div>
      : x.mustClue && open ? <div className="we-clues" data-testid="we-clues">{Array.from(x.word!).map((c, i) => c.trim() && <Btn key={i} onTap={() => { cue("stamp"); return act({ type: "CLUE", index: i }); }}>{c}</Btn>)}</div>
      : s.phase === "night" && !done && <div className="we-actions"><Btn className="we-btn main" data-testid="we-ready" off={!open && "先点开上面那张牌"} onTap={() => act({ type: "READY" })}>{open ? "记住了，等天亮" : "先点开牌看一眼"}</Btn></div>}
  </section>;
}

function Feed({ s, name, fix, note, line }: { s: WeSnapshot; name: Names; fix?: (n: number) => void; note?: (n: number) => void; line?: number | null }) {
  const box = useRef<HTMLOListElement>(null), stick = useRef(true), last = s.lines.at(-1)?.n;
  // 村长：正在答的那条一直看得见；其他人：停在最新一条。框变矮（键盘、短语弹出）时也一样
  const settle = useRef(() => {}), asked = s.lines.findLast((l) => l.kind === "ask" && l.by === s.mySeat)?.n;
  settle.current = () => {
    const el = box.current, on = fix && el?.querySelector<HTMLElement>("[data-on]"); if (!el) return;
    if (on) { const a = on.getBoundingClientRect(), b = el.getBoundingClientRect(); if (a.top < b.top + 6 || a.bottom > b.bottom - 6) el.scrollTop += a.top - b.top - 8; }
    else if (stick.current) el.scrollTop = el.scrollHeight;
  };
  useEffect(() => { stick.current = true; }, [asked]);
  useEffect(() => settle.current(), [last, s.lines.length, fix ? line : null]);
  useEffect(() => { const el = box.current; if (!el || typeof ResizeObserver === "undefined") return; const o = new ResizeObserver(() => settle.current()); o.observe(el); return () => o.disconnect(); }, []);
  const word = s.secret?.word ? plain(s.secret.word) : "";
  return <ol className="we-feed" ref={box} aria-label="提问记录" onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40; }}>
    {!s.lines.length && <li className="empty">{s.phase === "day" ? "还没人提问。先从大类问起：是活的吗？能吃吗？开口问的，等村长答完可以在这里补上问了什么" : "大家还没说话"}</li>}
    {s.lines.map((l) => {
      const near = fix && !l.answer && word && l.kind === "ask" && plain(l.text).includes(word);
      const jot = !!note && canNote(l, s.mySeat), tap = fix && l.kind === "ask" ? fix : jot ? note : null;
      const body = <><b>{name(l.by)}</b><span>{l.text || (jot ? <u>点这里补上问了什么</u> : "（开口问的）")}{l.noted && l.noted !== l.by && <small>{name(l.noted)}记的</small>}{near && <em>说到词了</em>}</span>{l.kind === "ask" && (l.answer ? <i className="we-chip" data-token={l.answer}>{WE_TOKEN_NAMES[l.answer]}{l.changed && "（改）"}</i> : <i className="we-chip wait">等村长</i>)}</>;
      return <li key={l.n} data-kind={l.kind} data-mine={l.by === s.mySeat || undefined} data-on={l.n === line || undefined}>{tap ? <button type="button" onClick={() => tap(l.n)}>{body}</button> : <div>{body}</div>}</li>;
    })}
  </ol>;
}
function Stock({ s }: { s: WeSnapshot }) {
  return <p className="we-stock" data-low={s.stock.yesno <= 6 || undefined}><span>是 / 不是 还剩 <b key={s.stock.yesno}>{s.stock.yesno}</b></span><span>可能 <b key={s.stock.maybe}>{s.stock.maybe}</b></span><span>{s.stock.close ? "很接近 1" : "很接近 用过了"}</span></p>;
}

function Day({ s, name, act, mayor, seated, queue, pick, line, setLine, clear }: { s: WeSnapshot; name: Names; act: Act; mayor: boolean; seated: boolean; queue: WeLine[]; pick: string | null; line: number | null; setLine: (n: number) => void; clear: () => void }) {
  const [sure, setSure] = useState(false), [note, setNote] = useState<number | null>(null);
  const noting = !mayor && seated ? s.lines.find((l) => l.n === note && canNote(l, s.mySeat)) ?? null : null;
  // 写到一半别人先记好了：收起来，说一声
  useEffect(() => { if (note !== null && !noting) { setNote(null); toast("已经有人记好了", "info", 1600); } }, [note, noting]);
  const fixed = s.lines.find((l) => l.n === line) ?? null, target = fixed ?? (pick ? null : queue[0] ?? null);
  const who = target?.by ?? pick;
  // 选中的问题一有答案就放下，回到排队的下一个；特意点开旧问题来改的不算
  const open = useRef(false), sel = useRef("");
  sel.current = `${line}|${pick}`;
  useEffect(() => { open.current = !!fixed && !fixed.answer; }, [line]);
  useEffect(() => { if (open.current && fixed?.answer) clear(); }, [fixed?.answer]);
  useEffect(() => setSure(false), [target?.n, pick]);
  const give = async (token: WeToken) => {
    if (!who) return;
    if (token === "correct" && !sure) { setSure(true); return; }
    const was = sel.current;
    if (await act(target ? { type: "ANSWER", line: target.n, token } : { type: "ANSWER_VOICE", player: who, token }) && sel.current === was) clear();
    setSure(false);
  };
  const used = (t: "yesno" | "maybe" | "close") => s.stock[t] <= 0;
  return <>
    <Feed s={s} name={name} fix={mayor ? setLine : undefined} note={!mayor && seated ? setNote : undefined} line={mayor ? target?.n : note} />
    <footer className="we-dock">
      {s.mask && <p className="we-mask" data-testid="we-mask" aria-label={`${s.mask.length} 个字：${s.mask.map((c) => c ?? "空").join("、")}`}>{s.mask.map((c, i) => c === " " ? <span key={i} /> : <b key={i} data-open={c ? "" : undefined}>{c}</b>)}</p>}
      <Stock s={s} />
      {mayor ? <div className="we-console" data-testid="we-console">
        <p className="we-target">{who ? <><b>{name(who)}</b>{target ? target.text ? `：${target.text}` : "（开口问的）" : " 开口问的"}{target?.answer && <button type="button" className="we-btn small" data-testid="we-unfix" onClick={clear}>不改了</button>}</> : "等人提问。有人开口问，就点他家的屋子"}{target?.answer ? <small><em>改答案</em>{queue.length > 0 && ` ${queue.length} 个在等`}</small> : queue.length > 1 && !pick && <small>后面还有 {queue.length - 1} 个</small>}{s.secret?.word && <span className="we-keep">词：<b>{s.secret.word}</b></span>}</p>
        {sure ? <div className="we-actions two"><button className="we-btn" onClick={() => setSure(false)}>点错了</button><Btn className="we-btn good" data-testid="we-sure" onTap={() => give("correct")}>确定，{name(who)} 猜中了</Btn></div>
          : <div className="we-tokens">
            <Btn data-token="yes" off={used("yesno") ? "这种标记用完了" : !who && "先点提问的那家"} houses={!who} onTap={() => give("yes")}>是</Btn>
            <Btn data-token="no" off={used("yesno") ? "这种标记用完了" : !who && "先点提问的那家"} houses={!who} onTap={() => give("no")}>不是</Btn>
            <Btn data-token="maybe" off={used("maybe") ? "这种标记用完了" : !who && "先点提问的那家"} houses={!who} onTap={() => give("maybe")}>可能</Btn>
            <Btn data-token="close" off={used("close") ? "这种标记用完了" : !who && "先点提问的那家"} houses={!who} onTap={() => give("close")}>很接近</Btn>
            <Btn data-token="far" off={s.farUsed && "「差远了」只能用一次"} onTap={() => act({ type: "FAR" })}>差远了</Btn>
            <Btn data-token="correct" off={!who && "先点猜中的那家"} houses={!who} onTap={() => give("correct")}>猜中了</Btn>
          </div>}
      </div> : seated ? <>{noting && <Note key={noting.n} line={noting} who={noting.by === s.mySeat ? "你" : name(noting.by)} act={act} onClose={() => setNote(null)} />}<Ask s={s} act={act} mine={queue.find((l) => l.by === s.mySeat) ?? null} ahead={queue.findIndex((l) => l.by === s.mySeat)} hidden={!!noting} onNote={setNote} /></> : <p className="we-muted">你在旁观，下一局再加入</p>}
    </footer>
  </>;
}
/** 补记开口问的问题：不占提问的位置，写到一半的提问也还在 */
function Note({ line, who, act, onClose }: { line: WeLine; who: string; act: Act; onClose: () => void }) {
  const [text, setText] = useState(line.text);
  const save = async () => { const t = text.trim(); if (t && await act({ type: "NOTE", line: line.n, text: t })) { cue("on"); onClose(); } };
  return <form className="we-ask" data-testid="we-note" onSubmit={(e) => { e.preventDefault(); void save(); }}>
    <p className="we-pending"><span>{who}开口问的，村长答 <i className="we-chip" data-token={line.answer!}>{WE_TOKEN_NAMES[line.answer!]}</i></span></p>
    <input data-testid="we-note-input" autoFocus value={text} maxLength={40} enterKeyHint="done" aria-label="问了什么" placeholder="问了什么？几个字就行" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault(); }} />
    <div className="we-actions two"><Btn className="we-btn" onTap={onClose}>先不记</Btn><Btn className="we-btn main" data-testid="we-note-save" off={!text.trim() && "先写问了什么"} onTap={save}>记下来</Btn></div>
  </form>;
}
function Ask({ s, act, mine, ahead, hidden, onNote }: { s: WeSnapshot; act: Act; mine: WeLine | null; ahead: number; hidden: boolean; onNote: (n: number) => void }) {
  const [text, setText] = useState("");
  const [quick, setQuick] = useState(false), whisper = as(s) === "whisperer", asked = s.lines.filter((l) => l.kind === "ask" && l.by === s.mySeat && l.answer).length;
  const send = async (type: "ASK" | "SAY") => { const t = text.trim(); if (t && await act({ type, text: t })) { setText(""); if (type === "ASK") setQuick(false); } };
  // 自己刚开口问的还空着：提醒一下；再问过三个问题就不提了，记录里还能点
  const blank = mine ? undefined : s.lines.filter((l) => l.kind === "ask").slice(-3).findLast((l) => l.by === s.mySeat && l.answer && !l.text);
  return <form className="we-ask" hidden={hidden} onSubmit={(e: FormEvent) => { e.preventDefault(); void send(mine ? "SAY" : "ASK"); }}>
    {mine && <p className="we-pending"><span>等村长回答：{mine.text}<small data-testid="we-ahead">{ahead > 0 ? `前面还有 ${ahead} 个` : "下一个就是你"}</small></span><Btn className="we-btn small" onTap={() => act({ type: "UNASK" })}>撤回</Btn></p>}
    {blank && <p className="we-pending" data-testid="we-blank"><span>你刚才开口问的，村长答 <i className="we-chip" data-token={blank.answer!}>{WE_TOKEN_NAMES[blank.answer!]}</i></span><Btn className="we-btn small" onTap={() => onNote(blank.n)}>记一下</Btn></p>}
    {whisper && <p className="we-status">{asked ? "你已经问过一次，再问你个人就输了" : "你是低语者，只能问一次"}</p>}
    {quick && <Quick words={DAY_WORDS} onSay={async (text) => { if (await act({ type: "SAY", text })) setQuick(false); }} />}
    <div className="we-inline"><input data-testid="we-input" value={text} maxLength={40} enterKeyHint="send" aria-label="提问或说话" placeholder={mine ? "先和大家聊聊" : "它能吃吗？ / 是冰箱吗？"} onFocus={() => setQuick(false)} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault(); }} /><button type="button" className="we-btn small" aria-expanded={quick} data-testid="we-quick" onClick={() => setQuick(!quick)}>短语</button></div>
    {/* 短语打开时占用按钮的位置，不去挤记录 */}
    <div className="we-actions two" hidden={quick}><Btn className="we-btn" data-testid="we-say" off={!text.trim() && "先在上面写一句"} onTap={() => send("SAY")}>说给大家听</Btn><Btn className="we-btn main" data-testid="we-ask" off={mine ? "先等村长答完上一个" : !text.trim() && "先在上面写个问题"} onTap={() => send("ASK")}>{mine ? "等村长答完" : "问村长"}</Btn></div>
  </form>;
}

const DAY_WORDS = ["有道理", "别急", "我有思路了", "方向不对", "先问大类", "快没时间了"], VOTE_WORDS = ["不是我", "问得很怪", "太安静了", "村长答得怪", "我信你", "先别投"];
function Quick({ words, onSay }: { words: string[]; onSay: (text: string) => Promise<void> }) {
  return <div className="we-quick">{words.map((w) => <Btn key={w} onTap={() => onSay(w)}>{w}</Btn>)}</div>;
}
function Judge({ s, name, act, mayor, seated, pick, now }: { s: WeSnapshot; name: Names; act: Act; mayor: boolean; seated: boolean; pick: string | null; now: number }) {
  const [quick, setQuick] = useState(false), [text, setText] = useState(""), [late, setLate] = useState(false);
  const hunt = s.phase === "hunt", wolf = !!s.mySeat && s.wolves.includes(s.mySeat), two = duel(s), judge = german(s);
  const wait = useMemo(() => s.seats.filter((id) => !s.voted.includes(id)), [s.voted, s.seats]);
  const canLate = mayor && s.lateUntil !== null && now < s.lateUntil && !s.voted.length;
  const goal = [s.deck.includes("seer") && "先知", s.deck.includes("fortune") && "算命师"].filter(Boolean).join("或");
  const send = async () => { const t = text.trim(); if (t && await act({ type: "SAY", text: t })) setText(""); };
  return <>
    <div className="we-verdict"><p>{hunt ? <><b>{name(s.guesser)}</b> 猜中了</> : s.endedBy === "tokens" ? "标记用完了，没人猜中" : "时间到了，没人猜中"}</p><strong data-testid="we-public-word">{s.word}</strong></div>
    {hunt ? <div className="we-hunt"><p>{wolf ? s.myPick ? `你指认了 ${name(s.myPick)}` : two ? `${goal}是对方，还是桌上那张牌？点一个指认` : `最后一次机会：点一栋屋子，指认${goal}` : `狼人是 ${s.wolves.map(name).join("、")}，正在找${goal}。别露出表情`}</p></div> : <Feed s={s} name={name} />}
    <footer className="we-dock">
      {hunt ? wolf && !s.myPick ? <Btn className="we-btn main wide" data-testid="we-hunt-go" off={!pick && (two ? "先点一个" : "先点一栋屋子")} houses onTap={() => act({ type: "HUNT", target: pick! })}>{pick ? `就是 ${name(pick)}` : two ? "先点一个" : "先点一栋屋子"}</Btn> : <p className="we-status">{s.huntDone.length ? `${s.huntDone.length}/${s.wolves.length} 只狼人已经指认` : "等狼人指认"}</p>
        : <>
          {judge && <p className="we-status">{mayor ? <>{name(s.seats.find((id) => id !== s.mayor)!)} 是真没猜出来，还是装的？<small>可以先盘问几句</small></> : "村长要判断你的身份，别直接说出来"}</p>}
          {two && !judge && seated && !s.myPick && <p className="we-status">狼人是对方，还是桌上那张牌？可以商量，但不能自称{goal}或村民</p>}
          {quick && <Quick words={VOTE_WORDS} onSay={async (t) => { if (await act({ type: "SAY", text: t })) setQuick(false); }} />}
          {seated && <form className="we-say" onSubmit={(e) => { e.preventDefault(); void send(); }}><input value={text} maxLength={60} placeholder="说说你怀疑谁" aria-label="说话" onChange={(e) => setText(e.target.value)} /><Btn type="submit" className="we-btn small" off={!text.trim() && "先写一句再说"}>说</Btn><button type="button" className="we-btn small" aria-expanded={quick} onClick={() => setQuick(!quick)}>短语</button></form>}
          {judge ? mayor && <div className="we-actions two"><Btn className="we-btn main" data-testid="we-accuse" onTap={() => act({ type: "VOTE", target: s.seats.find((id) => id !== s.mayor)! })}>他是狼人</Btn><Btn className="we-btn good" data-testid="we-trust" onTap={() => act({ type: "VOTE", target: WE_TABLE })}>他是村民</Btn></div>
            : !seated ? <p className="we-status">等大家投票</p> : s.myPick ? <p className="we-status">你{two ? "指了" : "投了"} {name(s.myPick)}，还在等 {wait.length > 3 ? `${wait.length} 人` : wait.map(name).join("、")}</p>
            : <Btn className="we-btn main wide" data-testid="we-vote-go" off={!pick && (two ? "先点一个" : "先点一栋屋子")} houses onTap={() => act({ type: "VOTE", target: pick! })}>{pick ? `${two ? "指" : "投给 "}${name(pick)}，${two ? "指" : "投"}了不能改` : two ? "点一个，指你觉得是狼人的" : "点一栋屋子，投你觉得是狼人的人"}</Btn>}
          {canLate && <button className="we-btn small" onClick={() => setLate(true)}>其实时间到之前有人猜中了</button>}
        </>}
    </footer>
    {late && canLate && <Sheet title="谁猜中的？" onClose={() => setLate(false)}><p>选了以后直接进入狼人指认。</p>{s.seats.filter((id) => id !== s.mayor).map((id) => <button key={id} className="we-btn" onClick={() => { setLate(false); void act({ type: "LATE_CORRECT", player: id }); }}>{name(id)}</button>)}</Sheet>}
  </>;
}
export const roleName = (r: WeRole) => WE_ROLE_NAMES[r];
