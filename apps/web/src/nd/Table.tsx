/** 对局：一屏看全。从上到下是顶栏、灯泡、该干什么、题目、这一步的主角、按钮。 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { NDAction, NDSnapshot } from "../../../../packages/shared/src/nd-protocol.ts";
import { answerersND } from "../../../../packages/naodong-scale/src/roles.ts";
import { LOOK_MS } from "../../../../packages/naodong-scale/src/show.ts";
import { useTurnAlert } from "../feel/index.ts";
import { Final } from "./Final.tsx";
import { Menu, type Page } from "./Menu.tsx";
import type { useNDRoom } from "./nd-net.ts";
import { Face, flyIn, HoldButton, hue, pc, Ring, stage, Topic, useBox, useRise, Vial, warm } from "./parts.tsx";
import { Rack } from "./Rack.tsx";
import { Bulbs, Scene, type Mood } from "./Scene.tsx";
import { buzz, cue } from "./sfx.ts";
import { Called, Spot } from "./Spot.tsx";
import { useStaged } from "./useStaged.ts";

export type Room = ReturnType<typeof useNDRoom>;
export type View = NonNullable<NDSnapshot["view"]>;
/** 点名翻牌时卡已经在灯下等着了，就从那儿接着演；不然从卡架上飞过去 */
const cardRect = (seat: number) => document.querySelector(`.nd-called [data-called="${seat}"]`)?.getBoundingClientRect() ?? document.querySelector(`.nd-rack [data-seat="${seat}"]`)?.getBoundingClientRect();
const MAX = 30;

export function Game({ room, s, v, party }: { room: Room; s: NDSnapshot; v: View; party: boolean }) {
  const me = s.mySeat!, captain = me === v.captain, name = (i: number) => v.players[i]?.name ?? "队友", boss = name(v.captain);
  const naming = !!v.options.naming, members = answerersND(v), writes = members.includes(me), named = v.named ?? null; // 点名翻牌时队长也写卡
  const host = s.players.find((p) => p.seat === me)?.id === s.hostId;
  const send = (a: NDAction) => room.act(a);
  const [fast, setFast] = useState(false), [auto, setAuto] = useState(false), [page, setPage] = useState<Page | null>(null);
  const [topic, setTopic] = useState<string | null>(null), [target, setTarget] = useState<number | null>(null), [guess, setGuess] = useState<number | null>(null);
  const [cover, setCover] = useState(false), [peek, setPeek] = useState(false);
  const st = useStaged(v, fast), phase = st.phase, off = room.pending || !room.online;
  useEffect(warm, []);
  useEffect(() => { setTopic(null); setTarget(null); setGuess(null); setAuto(false); setFast(false); setCover(false); }, [v.round]);
  useEffect(() => { setTarget(null); setGuess(null); }, [v.revealed.length]);
  useEffect(() => { setPeek(false); }, [phase]);

  // 打完先停在最后一轮的结果上，让大家看清楚；派对房里过几秒自己进结算
  const live = useRef(v.phase !== "FINISHED"), [held, setLook] = useState(false), look = held && !st.busy, over = phase === "FINISHED" && !held && !st.busy;
  useLayoutEffect(() => { if (v.phase !== "FINISHED") { live.current = true; setLook(false); } else if (live.current) { live.current = false; setLook(true); } }, [v.phase]);
  useEffect(() => { if (!look || !party) return; const t = setTimeout(() => setLook(false), LOOK_MS); return () => clearTimeout(t); }, [look, party]);

  const mine = (phase === "CHOOSE_TOPIC" && captain) || (phase === "ANSWER" && writes && !v.players[me].ready) || (phase === "ORDER" && captain) || (phase === "REVEAL" && captain && !auto && !st.busy) || (phase === "EXPERT" && captain && !st.busy) || (phase === "NAME" && captain && !st.busy) || (phase === "FLIP" && named === me && !st.busy) || (phase === "CAPTAIN_GUESS" && !captain && !st.busy) || (phase === "ROUND_END" && captain);
  useTurnAlert(mine, { sound: false });
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } if (phase === "REVEAL" || phase === "EXPERT" || (phase === "NAME" && !v.revealed.length)) cue("dark"); else if (mine) cue("turn"); }, [phase, v.round]);
  // 连着翻：演完一张，队长这边自动翻下一张
  useEffect(() => { if (!auto || !captain || v.phase !== "REVEAL" || st.busy || off) return; const t = setTimeout(() => void send({ type: "REVEAL_NEXT" }), 120); return () => clearTimeout(t); }, [auto, captain, v.phase, v.revealed.length, st.busy, off]);

  /* ---------- 排序：先在自己屏幕上换好，再发出去；连着换只发最新的 ---------- */
  const [order, setOrder] = useState<number[] | null>(null), queue = useRef<number[] | null>(null), sending = useRef(false);
  const reorder = (next: number[]) => {
    setOrder(next); queue.current = next;
    if (sending.current) return;
    sending.current = true;
    void (async () => {
      try { while (queue.current) { const o = queue.current; queue.current = null; await send({ type: "UPDATE_ORDER", order: o }); } }
      finally { sending.current = false; setOrder(null); }
    })();
  };
  // 点名翻牌：翻过的按翻开的先后排在前面，没翻的跟在后面
  const shown = st.revealed.map((r) => r.seat), line = [...shown, ...members.filter((i) => !shown.includes(i))];
  const seats = naming ? line : order && v.phase === "ORDER" ? order : v.order.length ? v.order : members;

  /* ---------- 倒计时 ---------- */
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!s.deadline && !s.flipAt) return; setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [s.deadline, s.flipAt]);
  const left = s.deadline && !st.busy ? Math.min(s.settings.seconds, Math.max(0, Math.ceil((s.deadline - now - room.offset.current) / 1000))) : null;
  useEffect(() => { if (left && left <= 10) cue("tick"); }, [left]);

  /* ---------- 键盘弹出来时，整桌缩到键盘上面 ---------- */
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport; if (!vv) return;
    const read = () => { const h = innerHeight - vv.height; const on = document.activeElement?.tagName === "TEXTAREA" && h > 120; setKb(on ? h : 0); if (on) scrollTo(0, 0); };
    vv.addEventListener("resize", read); vv.addEventListener("scroll", read); addEventListener("focusout", read);
    return () => { vv.removeEventListener("resize", read); vv.removeEventListener("scroll", read); removeEventListener("focusout", read); };
  }, []);

  const wrong = st.revealed.filter((r) => r.penalty).length, clean = !v.options.expert && wrong === 0;
  const mood: Mood = over ? (v.result?.success ? "glow" : "hush") : ["REVEAL", "NAME", "FLIP", "EXPERT", "CAPTAIN_GUESS"].includes(phase) ? "hush" : look && !v.result?.success ? "hush" : phase === "ROUND_END" && clean ? "glow" : "day";
  const [title, sub] = say();
  function say(): [string, string] {
    if (look) return v.result!.success ? ["五轮闯完了", `还亮着 ${v.unicorns} 盏灯`] : ["灯全灭了", "看看是哪几张排反了"];
    switch (phase) {
      case "CHOOSE_TOPIC": return captain ? ["你是队长", "挑一道题让大家答"] : [`队长 ${boss} 在挑题`, "等会儿每人拿到一个秘密数字"];
      case "ANSWER": return !writes ? ["大家在写卡", naming ? "收齐后由你点人翻牌" : "收齐后由你从小排到大"] : v.players[me].ready ? ["交好了", "收齐之前还能拿回来改"] : ["按你的数字写一句", "别把数字写出来"];
      case "ORDER": return captain ? ["把卡从小排到大", "拖着排，或点两张对调"] : [`队长 ${boss} 在排序`, "可以出声商量，别说出数字"];
      case "REVEAL": return captain ? (auto || st.busy ? ["灯下见真章", "后一张要比前一张大"] : ["轮到你翻卡", "后一张要比前一张大"]) : [`队长 ${boss} 在翻卡`, "后一张要比前一张大"];
      case "NAME": { if (st.busy) return ["灯下见真章", "后翻的要比前一张大"]; const last = st.revealed.at(-1); return captain ? ["点一个人翻牌", last ? `刚翻 ${last.number}，下一张要更大` : "先找数字最小的那个人"] : [`队长 ${boss} 在点人`, last ? `刚翻 ${last.number}，下一张要更大` : "从数字最小的人开始"]; }
      case "FLIP": return named === me ? [captain ? "你点了自己" : "队长点了你", "翻开你的数字"] : [`点了 ${name(named!)}`, "等 TA 翻开数字"];
      case "EXPERT": return captain ? ["猜一个人的数字", "点一张卡，再点一支试管"] : [`队长 ${boss} 在猜数字`, "猜错一次灭一盏灯"];
      case "CAPTAIN_GUESS": return captain ? ["大家在猜你的数字", "别出声"] : [`猜队长 ${boss} 的数字`, "商量好，由一个人来按"];
      case "ROUND_END": return [wrong ? `这轮错了 ${wrong} 次` : "这轮一次没错", `下一位队长：${name((v.captain + 1) % v.players.length)}`];
      default: return ["", ""];
    }
  }

  if (over) return (
    <main className="nd-world nd-game nd-over" data-mood={mood}>
      <Scene mood={mood} />
      <Top room={room} s={s} left={null} onMenu={() => setPage("menu")} />
      <Final v={v} me={me} />
      <div className="nd-dock">
        <button type="button" className="nd-secondary" onClick={() => setPage("review")}>看每一轮的卡</button>
        {host ? <button type="button" className="nd-primary" disabled={off} onClick={() => void send({ type: "REMATCH" })}>再来一局</button> : <p className="nd-idle">等房主再来一局</p>}
      </div>
      {page && <Menu page={page} go={setPage} room={room} s={s} />}
    </main>
  );

  const used = [...st.revealed.map((r) => r.number), ...(v.myNumber !== null ? [v.myNumber] : [])];
  const guessing = !st.busy && ((phase === "EXPERT" && captain) || (phase === "CAPTAIN_GUESS" && !captain));
  const strip = phase === "CHOOSE_TOPIC" || (phase === "ANSWER" && writes && !v.players[me].ready);
  return (
    <main className={`nd-world nd-game phase-${look ? "LOOK" : phase}${kb ? " typing" : ""}`} data-mood={mood} style={{ "--kb": kb + "px" } as CSSProperties}>
      <Scene mood={mood} />
      <Top room={room} s={s} left={left} onMenu={() => setPage("menu")} />
      <div className="nd-status">
        <span className="nd-rounds" role="img" aria-label={`第 ${v.round} 轮，一共 5 轮`}><b>第 {v.round} 轮</b>{[1, 2, 3, 4, 5].map((n) => <i key={n} className={n < v.round ? "done" : n === v.round ? "now" : ""} />)}</span>
        <Bulbs lit={st.lit} total={v.tokenTotal} breaking={st.judged && !!st.playing?.penalty} lighting={st.judged && st.relit} />
      </div>
      <Players s={s} v={v} me={me} phase={phase} show={strip} />
      <div className="nd-say" key={title}><h1>{title}</h1><p>{sub}</p>
        {v.myNumber !== null && phase !== "ANSWER" && !look && phase !== "ROUND_END" && !(captain && phase === "CAPTAIN_GUESS" && st.busy) && (
          <button type="button" className="nd-chip nd-peek" style={hue(v.myNumber)} aria-label={peek ? `我的数字是 ${v.myNumber}` : "按住看我的数字"} onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} setPeek(true); cue("paper"); }} onPointerUp={() => setPeek(false)} onPointerCancel={() => setPeek(false)} onContextMenu={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setPeek(true); }} onKeyUp={() => setPeek(false)} onBlur={() => setPeek(false)}>{peek ? <b>{v.myNumber}</b> : "按住看我的数字"}</button>
        )}
      </div>
      {v.topic && <Topic q={v.topic} mark={phase === "ANSWER" && !cover ? v.myNumber : null} />}
      <div className="nd-main">
        {phase === "CHOOSE_TOPIC" && (captain ? (
          <div className="nd-choices">{v.choices.map((q, i) => (
            <button type="button" key={q.id} className={topic === q.id ? "on" : topic ? "dim" : ""} aria-pressed={topic === q.id} style={{ animationDelay: `${i * 0.12}s` }} onClick={() => { cue("select"); buzz(8); setTopic(q.id); }}>
              <small>第 {i + 1} 题{q.spicy ? " · 放开聊" : ""}</small><strong>{q.text}</strong><span className="nd-ends"><span><b>1</b>{q.low}</span><span>{q.high}<b>10</b></span></span>
            </button>))}</div>
        ) : <div className="nd-wait"><div className="nd-shuffle" style={pc(v.captain)}><i /><i /><span className="nd-face">{[...boss][0]}</span></div></div>)}
        {phase === "ANSWER" && (writes && !v.players[me].ready
          ? <Writer room={room} s={s} v={v} me={me} cover={cover} setCover={setCover} />
          : <Tray v={v} me={me} />)}
        {["ORDER", "REVEAL", "NAME", "FLIP", "EXPERT", "CAPTAIN_GUESS", "ROUND_END", "FINISHED"].includes(phase) && (
          <Rack seats={seats} names={v.players.map((p) => p.name)} answers={v.answers} me={me} low={v.topic!.low} high={v.topic!.high}
            onOrder={phase === "ORDER" && captain && room.online ? reorder : undefined} revealed={st.revealed} lifted={st.playing?.seat ?? (phase === "FLIP" ? named : null)} blind={naming} late={look ? v.finalNumbers : null}
            picked={target} onPick={(phase === "EXPERT" || phase === "NAME") && captain && !st.busy ? (x) => { cue("select"); setTarget(x === target ? null : x); } : undefined} />
        )}
        {phase === "FLIP" && !st.busy && named !== null && <Called key={`${v.round}:${named}`} seat={named} name={name(named)} answer={v.answers[named]} mine={named === me} captain={named === v.captain} from={cardRect(named)} disabled={off} left={s.flipAt ? Math.max(0, Math.ceil((s.flipAt - now - room.offset.current) / 1000)) : null} onFlip={() => void send({ type: "FLIP" })} />}
        {st.playing && <Spot key={`${v.round}:${st.playing.seat}`} id={`${v.round}:${st.playing.seat}`} r={st.playing} name={name(st.playing.seat)} answer={v.answers[st.playing.seat]} mine={st.playing.seat === me} prev={st.prev} relit={st.relit} from={cardRect(st.playing.seat)} fast={fast} captain={st.playing.seat === v.captain} landed={naming} />}
      </div>
      {guessing && <div className="nd-picker" role="group" aria-label="选一个数字">{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
        <button type="button" key={n} disabled={used.includes(n)} className={guess === n ? "on" : ""} style={hue(n)} aria-pressed={guess === n} aria-label={used.includes(n) ? `${n}，不可能，已经有主了` : `${n}`} onClick={() => { cue("fill", n); buzz(6); setGuess(n); }}><Vial n={n} /><b>{n}</b></button>))}</div>}
      <div className="nd-dock">{dock()}</div>
      {!room.online && <p className="nd-offline" role="status">断线了，正在重连，写好的不会丢</p>}
      {page && <Menu page={page} go={setPage} room={room} s={s} />}
    </main>
  );

  function dock() {
    const skip = st.busy && !fast && <button type="button" className="nd-secondary" onClick={() => setFast(true)}>快放</button>;
    if (st.busy) return <>{skip}<p className="nd-idle">{captain && auto ? "正在连着翻" : "正在揭晓"}</p></>;
    if (look) return <button type="button" className="nd-primary" onClick={() => { cue("paper"); setLook(false); }}>看结算</button>;
    switch (phase) {
      case "CHOOSE_TOPIC": return captain ? <>
        <button type="button" className="nd-secondary" disabled={off || v.swapsLeft[me] <= 0} onClick={() => { setTopic(null); cue("paper"); void send({ type: "SWAP_TOPICS" }); }}>{v.swapsLeft[me] > 0 ? `都玩过，换两题（剩 ${v.swapsLeft[me]} 次）` : "换题次数用完了"}</button>
        <button type="button" className="nd-primary" disabled={off || !topic} onClick={() => { cue("submit"); void send({ type: "CHOOSE_TOPIC", topicId: topic! }); }}>{topic ? `就选第 ${v.choices.findIndex((q) => q.id === topic) + 1} 题` : "先点一道题"}</button></>
        : <p className="nd-idle">等 {boss} 选好</p>;
      case "ANSWER": {
        if (writes && !v.players[me].ready) return null; // 按钮在写卡的框里
        const n = members.filter((i) => v.players[i].ready).length, text = <p className="nd-idle">交了 {n} / {members.length} 张</p>;
        return !writes ? text : <>{text}<button type="button" className="nd-secondary" disabled={off} onClick={() => { cue("paper"); void send({ type: "WITHDRAW_ANSWER" }); }}>拿回来改</button></>;
      }
      case "ORDER": return captain ? <HoldButton label="按住锁定顺序" disabled={!room.online} onDone={() => { cue("lock"); void send({ type: "LOCK_ORDER", order: seats }); }} /> : <p className="nd-idle">{boss} 锁定后开始揭晓</p>;
      case "REVEAL": return captain && !auto ? <>
        <button type="button" className="nd-secondary" disabled={off} onClick={() => setAuto(true)}>连着翻完</button>
        <button type="button" className="nd-primary" disabled={off} onClick={() => void send({ type: "REVEAL_NEXT" })}>翻第 {v.revealed.length + 1} 张</button></>
        : <p className="nd-idle">{captain ? "正在连着翻" : `等 ${boss} 翻第 ${v.revealed.length + 1} 张`}</p>;
      case "NAME": return captain ? <button type="button" className="nd-primary" disabled={off || target === null} onClick={() => { cue("lock"); void send({ type: "NAME_PLAYER", target: target! }); }}>{target === null ? "先点一张卡" : target === me ? "翻我自己的" : `请 ${name(target)} 翻牌`}</button> : <p className="nd-idle">等 {boss} 点人</p>;
      case "FLIP": return named === me ? <button type="button" className="nd-primary" disabled={off} onClick={() => void send({ type: "FLIP" })}>翻开我的数字</button> : <p className="nd-idle">等 {name(named!)} 翻牌</p>;
      case "EXPERT": return captain ? <button type="button" className="nd-primary" disabled={off || target === null || !guess} onClick={() => void send({ type: "GUESS_EXACT", target: target!, guess: guess! })}>{target === null ? "先点一张卡" : !guess ? "再点一支试管" : `猜 ${name(target)} 是 ${guess}`}</button> : <p className="nd-idle">等 {boss} 来猜</p>;
      case "CAPTAIN_GUESS": return captain ? <p className="nd-idle">等大家商量</p> : <button type="button" className="nd-primary" disabled={off || !guess} onClick={() => void send({ type: "GUESS_CAPTAIN", guess: guess! })}>{guess ? `一起猜 ${guess}` : "先点一支试管"}</button>;
      case "ROUND_END": return captain ? <button type="button" className="nd-primary" disabled={off} onClick={() => { cue("submit"); void send({ type: "NEXT_ROUND" }); }}>开始第 {v.round + 1} 轮</button> : <p className="nd-idle">等 {boss} 开始下一轮</p>;
      default: return null;
    }
  }
}

export function Top({ room, s, left, onMenu }: { room: Room; s: NDSnapshot; left: number | null; onMenu: () => void }) {
  return (
    <header className="nd-top nd-room-actions">
      <a className="nd-chip" href="/">‹ 大厅</a><span className="nd-code">房间 {s.code}</span>
      {left !== null && <Ring left={left} total={s.settings.seconds || 60} />}
      <button type="button" className="nd-chip" onClick={onMenu} disabled={!room.snapshot}>菜单</button>
    </header>
  );
}

function Players({ s, v, me, phase, show }: { s: NDSnapshot; v: View; me: number; phase: View["phase"]; show: boolean }) {
  const n = v.players.length;
  return (
    <ul className={"nd-players" + (show ? "" : " aside") + (n > 5 ? " many" : "")} style={{ "--cols": n > 5 ? Math.ceil(n / 2) : n } as CSSProperties} aria-label="这桌的人">
      {v.players.map((p, i) => {
        const on = s.players.find((x) => x.seat === i)?.connected !== false, cap = i === v.captain;
        const state = !on ? "掉线了" : cap && phase !== "ANSWER" ? "队长" : cap && !answerersND(v).includes(i) ? "队长" : phase === "ANSWER" ? (p.ready ? "交了" : "在写") : i === me ? "我" : "";
        return <li key={i} style={pc(i)} className={[i === me && "me", cap && "cap", !on && "off", phase === "ANSWER" && p.ready && "ready"].filter(Boolean).join(" ")}><Face i={i} name={p.name} /><span>{p.name}</span>{state && <small>{state}</small>}</li>;
      })}
    </ul>
  );
}

/** 写答题卡：左边是自己的试管，右边是卡片 */
function Writer({ room, s, v, me, cover, setCover }: { room: Room; s: NDSnapshot; v: View; me: number; cover: boolean; setCover: (x: boolean) => void }) {
  const key = `nd:draft:${s.code}:${s.players.find((p) => p.seat === me)?.id}:${v.round}:${v.topic?.id ?? ""}`;
  const [text, setText] = useState(() => { try { return localStorage.getItem(key) ?? ""; } catch { return ""; } });
  const edit = (t: string) => { const x = t.replace(/\n/g, ""); setText(x); try { localStorage.setItem(key, x); } catch {} };
  const len = [...text.trim()].length, bad = room.pending || !room.online || len < 1 || len > MAX, n = v.myNumber ?? 0;
  const level = useRise(n, { at: 350, step: 90, key: `${v.round}`, sound: true }), shown = cover ? 0 : level;
  const submit = () => { if (bad) return; cue("submit"); buzz([14, 40, 22]); void room.act({ type: "SUBMIT_ANSWER", text: text.trim() }); };
  return (
    <form className="nd-writer" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <button type="button" className="nd-mine" style={hue(Math.max(1, shown))} aria-label={cover ? "显示我的数字" : `我的数字是 ${n}，点一下遮住`} onClick={() => { cue("paper"); setCover(!cover); }}><small>我的数字</small><Vial n={shown} /><b key={shown}>{cover ? "?" : level || ""}</b><small>{cover ? "点开看" : "点我遮住"}</small></button>
      <div className="nd-paper">
        <textarea aria-label="答题卡回答" enterKeyHint="send" value={text} placeholder={cover ? "写下你的回答" : `写一个 ${n} 分程度的回答`} onChange={(e) => edit(e.target.value)} aria-invalid={len > MAX} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
        <div className="nd-paper-foot"><span className={len > MAX ? "bad" : ""}>{len > MAX ? `多了 ${len - MAX} 个字` : `${len} / ${MAX}`}</span><button type="submit" className="nd-primary" disabled={bad}>{len ? "交卡" : "写了才能交"}</button></div>
      </div>
    </form>
  );
}

/** 等大家交卡：交上来的扣在桌上，自己的那张看得到字 */
function Tray({ v, me }: { v: View; me: number }) {
  const list = answerersND(v), ready = list.filter((i) => v.players[i].ready).length, was = useRef(ready);
  useEffect(() => { if (ready > was.current) cue("arrive"); was.current = ready; }, [ready]);
  // 按空位挑列数，让卡片尽量大
  const [ref, box] = useBox<HTMLDivElement>(); let cols = 1, cw = 0;
  for (let c = 1; c <= list.length; c++) { const rows = Math.ceil(list.length / c), w = Math.min((box.w - 10 * (c - 1)) / c, ((box.h - 10 * (rows - 1)) / rows - 32) / 1.24, 150); if (w > cw + 0.5) { cols = c; cw = w; } }
  return (
    <div className="nd-tray" ref={ref} style={{ "--cols": cols, "--cw": Math.floor(cw) + "px", "--ch": Math.floor(cw * 1.24) + "px" } as CSSProperties}>
      {list.map((i) => <div key={i} className="nd-slot" style={pc(i)}>
        {v.players[i].ready ? <Landed key="card" mine={i === me} text={i === me ? v.answers[i] : null} /> : <span className="nd-writing" aria-hidden="true"><i /><i /><i /></span>}
        <small><Face i={i} name={v.players[i].name} />{v.players[i].name}</small></div>)}
    </div>
  );
}
function Landed({ mine, text }: { mine: boolean; text: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { const r = ref.current!.getBoundingClientRect(); flyIn(ref.current, new DOMRect(r.left, r.top - 160, r.width, r.height), { turn: 14, ms: 380, lift: 0 }); }, []);
  return <div ref={ref} className={"nd-facedown" + (mine ? " mine" : "")}>{mine ? <strong>{text}</strong> : <img src={stage("bulb-off")} alt="已交卡" />}</div>;
}
