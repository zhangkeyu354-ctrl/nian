import { hasRoomInvitation } from "../room-entry-intent.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { useSeenSync } from "../seen.ts";
import { HostKickList } from "../KickButton.tsx";
import { feel } from "../drawing/feel.ts";
import { RollingNumber, staggerStyle, toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import type { MDSnapshot } from "../../../../packages/shared/src/md-protocol.ts";
import { MAX_CLUE_LEN, MAX_GUESS_LEN, MIN_PLAYERS, MAX_PLAYERS, CURSE_PENALTY } from "../../../../packages/miao-dian/src/index.ts";
import { useMDRoom } from "./md-net.ts";
import { Cat } from "./cat.tsx";
import "./md.css";

type Room = ReturnType<typeof useMDRoom>;
type View = NonNullable<MDSnapshot["view"]>;
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};

function Logo({ small }: { small?: boolean }) {
  return (
    <div className={"md-logo" + (small ? " small" : "")}>
      {!small && <Cat size={112} />}
      <h1><span>喵</span><span>电</span><span>感</span><span>应</span></h1>
      {!small && <p>MAUDIT MOT DIT · 3–6 人猜词派对</p>}
    </div>
  );
}

function Paws({ n, lit }: { n: number; lit?: number }) {
  return (
    <span className="md-paws" aria-label={n + " 条提示"}>
      {Array.from({ length: n }, (_, i) => (
        <svg key={i} className={lit !== undefined && i < lit ? "lit" : ""} viewBox="0 0 24 24" width="18" height="18">
          <ellipse cx="12" cy="16" rx="6" ry="5" />
          <circle cx="5" cy="9.5" r="2.3" /><circle cx="9.5" cy="5.5" r="2.4" /><circle cx="14.5" cy="5.5" r="2.4" /><circle cx="19" cy="9.5" r="2.3" />
        </svg>
      ))}
    </span>
  );
}

function Rules() {
  return (
    <details className="md-card md-rules">
      <summary>怎么玩</summary>
      <ol>
        <li>轮流当出题人。出题人从两个秘密词里挑一个，每个词都写着<b>必须用几条提示</b>让人猜中（1–5 条）。词和数字只有出题人知道。</li>
        <li>出题人一次给<b>一条提示</b>，只能是一个词，要和谜底有关；不能包含谜底的字，不能和之前的提示重复或同音近义。</li>
        <li>每条提示后，其他人<b>每人可以猜一次</b>（5 人以上每条提示最多 3 人猜）。</li>
        <li>第 <b>k</b> 条提示时有人猜中：猜中的人得 <b>k</b> 分。如果 k 正好等于规定数，出题人也得 <b>k</b> 分；猜得太早，出题人一分没有。规定数用完都没人猜中，谁都不得分。</li>
        <li>规定 1 条提示的词一条就猜中：出题人<b>连庄</b>再出一题。带霉运标记的词被猜中后，出题人给一位对手发<b>霉运卡</b>（终局 −1）。</li>
        <li>大家多数认为某条提示和谜底<b>无关</b>，出题人拿走<b>诅咒</b>（终局 −{CURSE_PENALTY}）；已经拿着诅咒又被诅咒，分数立刻清零。出题人<b>想太久</b>，多数同意也可以给他一张霉运卡。</li>
        <li>每人当两次出题人后结束，总分最高的人获胜。</li>
      </ol>
      <p className="md-note"><b>打字模式</b>：提示和答案都在手机上输入，字完全一样自动算对，近义说法由出题人判断。<b>语音模式</b>：大家开着语音直接说，出题人每说完一条提示点一下，再点选谁猜中。</p>
    </details>
  );
}

export function MiaoDian(credentials: { code?: string; token?: string } = {}) {
  const room = useMDRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  const sv = s?.view;
  useSeenSync("md", { code: s?.code, seated: s?.mySeat != null, inGame: !!sv && sv.phase !== "FINISHED" }, [...(sv?.options.map((o) => o.word) ?? []), sv?.word, ...(sv?.log.map((l) => l.word) ?? [])], (ids) => room.act({ type: "SEEN", ids }));
  const [name, setName] = useState(() => storage.get("md:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); storage.set("md:name", n); };
  if (!s || s.mySeat === null) {
    return tokenRoomView(room, "md", !!credentials.code, "md-primary", (
      <main className="md-app md-entry">
        <Sky />
        <a className="md-back" href="/">‹ 大厅</a>
        <Logo />
        <section className="md-card md-form">
          <label>昵称<input value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" /></label>
          {s && s.mySeat === null ? (
            <button className="md-primary" disabled={room.pending} onClick={() => room.claim(name)}>入座 {s.code}</button>
          ) : (
            <>
              {!hasRoomInvitation() && <button className="md-primary" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>}
              <div className="md-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button>
              </div>
            </>
          )}
          {room.error && <p className="md-error">{room.error}</p>}
        </section>
        <Rules />
      </main>
    ));
  }
  return tokenRoomView(room, "md", !!credentials.code, "md-primary", s.view ? <Game room={room} s={s} v={s.view} /> : <Lobby room={room} s={s} />, ".md-top, .md-head");
}

function Sky({ moon = true }: { moon?: boolean }) {
  return (
    <div className="md-sky" aria-hidden="true">
      {moon && <i className="md-moon" />}
      {Array.from({ length: 14 }, (_, i) => <b key={i} style={{ left: `${(i * 37) % 100}%`, top: `${(i * 53) % 46}%`, animationDelay: `${(i % 5) * 0.7}s` }} />)}
    </div>
  );
}

function Lobby({ room, s }: { room: Room; s: MDSnapshot }) {
  const me = s.players[s.mySeat!];
  const host = s.hostId === me.id;
  const full = s.players.length === s.settings.count;
  const allReady = full && s.players.every((p) => p.ready);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=md&room=" + s.code); setCopied(true); toast("已复制邀请链接", "success"); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  const set = (count: number, mode = s.settings.mode) => room.act({ type: "SET_SETTINGS", count, mode });
  return (
    <main className="md-app">
      <Sky moon={false} />
      <a className="md-back" href="/">‹ 大厅</a>
      <header className="md-head">
        <Logo small />
        <button className="md-code" onClick={share}><span>房间号</span><b>{s.code}</b><small>{copied ? "已复制邀请链接" : "点击复制邀请链接"}</small></button>
      </header>
      <section className="md-card">
        <h2 className="md-h">玩法</h2>
        <div className="md-modes" role="radiogroup">
          {(["text", "voice"] as const).map((m) => (
            <button key={m} role="radio" aria-checked={s.settings.mode === m} className={s.settings.mode === m ? "on" : ""} disabled={!host} onClick={() => set(s.settings.count, m)}>
              <b>{m === "text" ? "打字" : "语音"}</b>
              <small>{m === "text" ? "提示和答案都在手机上输入" : "开着语音说，出题人点选谁猜中"}</small>
            </button>
          ))}
        </div>
        {!host && <p className="md-hint">由房主选择</p>}
      </section>
      <section className="md-card">
        <div className="md-row">
          <h2 className="md-h">座位 {s.players.length}/{s.settings.count}</h2>
          {host && (
            <div className="md-stepper">
              <button disabled={s.settings.count <= Math.max(MIN_PLAYERS, s.players.length)} onClick={() => set(s.settings.count - 1)} aria-label="减少人数">−</button>
              <span>{s.settings.count} 人</span>
              <button disabled={s.settings.count >= MAX_PLAYERS} onClick={() => set(s.settings.count + 1)} aria-label="增加人数">+</button>
            </div>
          )}
        </div>
        <ul className="md-seats">
          {Array.from({ length: s.settings.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                <span className="md-seat-no">{i + 1}</span>
                <span className="md-seat-name">{p ? p.name : "等待加入"}{p?.id === s.hostId && <em>房主</em>}{p && p.id === me.id && <em className="me">我</em>}</span>
                {p && <span className="md-seat-state">{p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>}
                {p && p.id !== me.id && <button className="md-ghost" onClick={() => room.act({ type: "SWAP_SEAT", target: i })}>换座</button>}
              </li>
            );
          })}
        </ul>
        {host && <HostKickList players={s.players} me={me.id} onKick={(id) => room.act({ type: "KICK", target: s.players.findIndex((p) => p.id === id) })} />}
      </section>
      <div className="md-dock">
        <button className={me.ready ? "md-secondary" : "md-primary"} disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
        {host && <button className="md-primary" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : full ? "等大家准备" : "人还没齐"}</button>}
        <button className="md-ghost" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开</button>
      </div>
      {room.error && <p className="md-error">{room.error}</p>}
      <Rules />
    </main>
  );
}

function Countdown({ deadline, offset }: { deadline: number | null; offset: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - (now + offset)) / 1000));
  return <span className={"md-timer" + (left <= 10 ? " low" : "")}>{left}s</span>;
}

function Game({ room, s, v }: { room: Room; s: MDSnapshot; v: View }) {
  const me = s.mySeat!;
  const name = (i: number) => v.players[i]?.name ?? "";
  const isD = me === v.describer;
  const host = s.hostId === s.players[me]?.id;
  const offset = room.offset.current;
  const prevLog = useRef(v.log.length);
  useEffect(() => {
    if (v.log.length > prevLog.current) {
      const l = v.log[v.log.length - 1];
      feel(l.winners.includes(me) || (l.describerScored && l.describer === me) ? "win" : l.winners.length ? "stamp" : "lose");
    }
    prevLog.current = v.log.length;
  }, [v.log.length]);
  const topRef = useRef<HTMLElement>(null);
  const isMyTurn = (isD && (v.phase === "PICK" || v.phase === "CLUE" || v.phase === "JUDGE" || v.phase === "BADLUCK")) || (!isD && v.phase === "GUESS");
  const { turnFlash } = useTurnAlert(isMyTurn, { bannerRef: topRef });
  useEffect(() => { if (isD && (v.phase === "PICK" || v.phase === "CLUE" || v.phase === "JUDGE")) feel("turn"); }, [v.phase, isD]);
  if (v.phase === "FINISHED") return <Final room={room} v={v} me={me} host={host} name={name} />;
  return (
    <main className={"md-app md-game phase-" + v.phase.toLowerCase()}>
      <header ref={topRef} className={"md-top" + (turnFlash ? " feel-turn-flash" : "")}>
        <a className="md-back inline" href="/">‹</a>
        <div className="md-turn">第 {Math.min(v.turn, v.totalTurns)}/{v.totalTurns} 题{v.replay && v.phase === "REVEAL" ? " · 连庄" : ""}</div>
        <div className="md-mode-tag">{v.mode === "text" ? "打字" : "语音"}</div>
      </header>
      <Scores v={v} me={me} name={name} />
      {room.error && <p className="md-error" onClick={() => room.setError("")}>{room.error}</p>}
      <VoteBanner room={room} v={v} me={me} name={name} deadline={s.voteDeadline} offset={offset} />
      <Stage room={room} v={v} me={me} isD={isD} name={name} deadline={s.deadline} offset={offset} />
      {!isD && ["PICK", "CLUE", "GUESS", "JUDGE"].includes(v.phase) && !v.vote && (
        <div className="md-tools">
          <button className="md-ghost" disabled={room.pending} onClick={() => room.act({ type: "CALL_VOTE", kind: "slow" })}>⏳ 想太久了</button>
        </div>
      )}
    </main>
  );
}

function Scores({ v, me, name }: { v: View; me: number; name: (i: number) => string }) {
  return (
    <ol className="md-scores">
      {v.players.map((_, i) => (
        <li key={i} className={(i === v.describer ? "d " : "") + (i === me ? "me" : "")}>
          {i === v.describer && <span className="md-box-tag">出题</span>}
          <b className="md-score-n">{v.score[i]}</b>
          <span className="md-score-name">{name(i)}</span>
          <span className="md-marks">
            {v.badLuck[i] > 0 && <i className="md-bad" title="霉运卡">−{v.badLuck[i]}</i>}
            {v.curse === i && <i className="md-curse" title="诅咒 −4">诅咒</i>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function VoteBanner({ room, v, me, name, deadline, offset }: { room: Room; v: View; me: number; name: (i: number) => string; deadline: number | null; offset: number }) {
  if (!v.vote) return null;
  const vt = v.vote;
  const voted = vt.yes.includes(me) || vt.no.includes(me);
  const isD = me === v.describer;
  const need = Math.floor(v.players.length / 2) + 1;
  return (
    <section className={"md-vote " + vt.kind}>
      <div>
        <b>{vt.kind === "curse" ? `${name(vt.by)} 觉得第 ${vt.clue + 1} 条提示「${v.clues[vt.clue]?.text || "（语音）"}」和谜底无关` : `${name(vt.by)} 觉得 ${name(v.describer)} 想太久了`}</b>
        <small>{vt.kind === "curse" ? `过半数（${need} 人）同意，出题人拿走诅咒` : `过半数（${need} 人）同意，出题人拿一张霉运卡`} · 同意 {vt.yes.length} / 反对 {vt.no.length} <Countdown deadline={deadline} offset={offset} /></small>
      </div>
      {!isD && !voted && (
        <div className="md-vote-btns">
          <button className="md-primary small" onClick={() => room.act({ type: "VOTE", ok: true })}>同意</button>
          <button className="md-secondary small" onClick={() => room.act({ type: "VOTE", ok: false })}>不同意</button>
        </div>
      )}
      {(isD || voted) && <span className="md-wait">等其他人投票…</span>}
    </section>
  );
}

function ClueTrail({ v, me, name, target }: { v: View; me: number; name: (i: number) => string; target: number | null }) {
  const slots = target ?? v.clues.length;
  if (!slots && !v.clues.length) return null;
  return (
    <ol className="md-trail">
      {Array.from({ length: Math.max(slots, v.clues.length) }, (_, i) => {
        const c = v.clues[i];
        const now = i === v.clues.length - 1 && (v.phase === "GUESS" || v.phase === "JUDGE");
        return (
          <li key={i} className={(c ? "given" : "todo") + (now ? " now" : "") + (target !== null && i === target - 1 ? " goal" : "")}>
            <span className="md-trail-no">{i + 1}</span>
            <div className="md-trail-body">
              <b className="md-clue-word">{c ? c.text || "（已口头提示）" : target !== null && i === target - 1 ? "这一条正好猜中" : "…"}</b>
              {c && c.guesses.length > 0 && (
                <ul className="md-guesses">
                  {c.guesses.map((g) => (
                    <li key={g.seat} className={(c.correct.includes(g.seat) ? "right " : "") + (g.pass ? "pass" : "")}>
                      <span>{name(g.seat)}</span>
                      {"hidden" in g && g.hidden ? <em>已猜 ✓</em> : g.pass ? <em>不猜</em> : <q>{g.text}</q>}
                      {g.seat === me && <small>我</small>}
                    </li>
                  ))}
                </ul>
              )}
              {c && v.mode === "voice" && c.correct.length > 0 && <p className="md-voice-right">{c.correct.map(name).join("、")} 猜中！</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function Stage({ room, v, me, isD, name, deadline, offset }: { room: Room; v: View; me: number; isD: boolean; name: (i: number) => string; deadline: number | null; offset: number }) {
  const d = name(v.describer);
  if (v.phase === "PICK") {
    if (!isD)
      return (
        <section className="md-box closed">
          <Cat mood="sleep" size={96} />
          <p><b>{d}</b> 正在盒子里挑词…</p>
          <small>两个词二选一，要用几条提示猜中只有 TA 知道</small>
        </section>
      );
    return (
      <section className="md-pick">
        <p className="md-lead">挑一个秘密词 <Countdown deadline={deadline} offset={offset} /></p>
        <div className="md-options">
          {v.options.map((o, i) => (
            <button key={i} className="md-word-card" disabled={room.pending} onClick={() => { feel("select"); room.act({ type: "PICK", index: i }); }}>
              <span className="md-sigil">{i === 0 ? "☾" : "✦"}</span>
              <b>{o.word}</b>
              <span className="md-need">正好 <em>{o.target}</em> 条提示猜中</span>
              <Paws n={o.target} />
              <span className="md-effects">
                {o.target === 1 && <i className="fx replay">成功可连庄</i>}
                {o.badLuck && <i className="fx bad">猜中后发霉运卡</i>}
              </span>
            </button>
          ))}
        </div>
        <button className="md-swap" disabled={room.pending || v.swapsLeft[me] <= 0} onClick={() => { feel("tap"); room.act({ type: "REDRAW" }); }}>
          {v.swapsLeft[me] > 0 ? `两个都玩过，换一张（还剩 ${v.swapsLeft[me]} 次）` : "本局换词次数用完了"}
        </button>
        <p className="md-hint">提示太明显，别人会提前猜中、你一分没有；太模糊，可能谁都猜不到。</p>
      </section>
    );
  }
  if (v.phase === "REVEAL") return <Reveal room={room} v={v} me={me} name={name} deadline={deadline} offset={offset} />;
  return (
    <>
      {isD && v.word && (
        <section className="md-secret">
          <span>谜底</span><b>{v.word}</b>
          <span className="md-secret-need">第 <em>{v.target}</em> 条提示时正好猜中</span>
          <Paws n={v.target ?? 0} lit={v.clues.length} />
        </section>
      )}
      <ClueTrail v={v} me={me} name={name} target={isD ? v.target : null} />
      {v.phase === "CLUE" && (isD ? <GiveClue room={room} v={v} deadline={deadline} offset={offset} /> : <Waiting text={`${d} 在想第 ${v.clues.length + 1} 条提示…`} deadline={deadline} offset={offset} />)}
      {v.phase === "GUESS" && <Guess room={room} v={v} me={me} isD={isD} name={name} deadline={deadline} offset={offset} />}
      {v.phase === "JUDGE" && (isD ? <Judge room={room} v={v} name={name} deadline={deadline} offset={offset} /> : <Waiting text={v.mode === "voice" ? `第 ${v.clues.length} 条提示，大声说出你的答案！${d} 会点选谁猜中` : `${d} 在判断大家的答案算不算对…`} deadline={deadline} offset={offset} voice={v.mode === "voice"} />)}
      {v.phase === "BADLUCK" && (isD ? <BadLuck room={room} v={v} me={me} name={name} /> : <Waiting text={`猜中了！${d} 正在挑人发霉运卡…`} deadline={deadline} offset={offset} />)}
    </>
  );
}

function Waiting({ text, deadline, offset, voice }: { text: string; deadline?: number | null; offset?: number; voice?: boolean }) {
  return (
    <section className={"md-waiting" + (voice ? " voice" : "")}>
      {voice ? <span className="md-mic" aria-hidden="true" /> : <span className="md-dots" aria-hidden="true"><i /><i /><i /></span>}
      <p>{text}</p>
      {deadline !== undefined && <Countdown deadline={deadline ?? null} offset={offset ?? 0} />}
    </section>
  );
}

/** 中文输入法安全的输入框：拼音组字时不截断、不改写，组字完成后再处理。 */
function ImeInput({ value, onValue, onEnter, placeholder, clean }: { value: string; onValue: (v: string) => void; onEnter: () => void; placeholder: string; clean?: (v: string) => string }) {
  const composing = useRef(false);
  return (
    <input
      value={value}
      onChange={(e) => onValue(composing.current || !clean ? e.target.value : clean(e.target.value))}
      onCompositionStart={() => (composing.current = true)}
      onCompositionEnd={(e) => { composing.current = false; onValue(clean ? clean(e.currentTarget.value) : e.currentTarget.value); }}
      onKeyDown={(e) => { if (e.key === "Enter" && !composing.current && !e.nativeEvent.isComposing) onEnter(); }}
      placeholder={placeholder}
      enterKeyHint="send"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
    />
  );
}

function GiveClue({ room, v, deadline, offset }: { room: Room; v: View; deadline: number | null; offset: number }) {
  const [text, setText] = useState("");
  const k = v.clues.length + 1;
  if (v.mode === "voice")
    return (
      <section className="md-act">
        <p className="md-lead">现在说出第 {k} 条提示（只能是一个词） <Countdown deadline={deadline} offset={offset} /></p>
        <button className="md-primary big" disabled={room.pending} onClick={() => { feel("submit"); room.act({ type: "CLUE", text: "" }); }}>我说完第 {k} 条提示了</button>
      </section>
    );
  const send = async () => {
    const t = text.trim();
    if (!t || room.pending) return;
    if ([...t].length > MAX_CLUE_LEN) return room.setError(`提示最多 ${MAX_CLUE_LEN} 个字`);
    feel("submit");
    if (await room.act({ type: "CLUE", text: t })) setText("");
  };
  return (
    <section className="md-act">
      <p className="md-lead">第 {k} 条提示 <Countdown deadline={deadline} offset={offset} /></p>
      <div className="md-input">
        <ImeInput value={text} onValue={setText} clean={(t) => t.replace(/\s/g, "")} onEnter={send} placeholder="一个词，和谜底有关" />
        <button className="md-primary" disabled={room.pending || !text.trim()} onClick={send}>{room.pending ? "发送中…" : "发出"}</button>
      </div>
      <p className="md-hint">不能包含谜底的字，不能和前面的提示重复。</p>
    </section>
  );
}

function Guess({ room, v, me, isD, name, deadline, offset }: { room: Room; v: View; me: number; isD: boolean; name: (i: number) => string; deadline: number | null; offset: number }) {
  const [text, setText] = useState("");
  const c = v.clues[v.clues.length - 1];
  const mine = c.guesses.find((g) => g.seat === me);
  const real = c.guesses.filter((g) => !g.pass).length;
  const waitingFor = v.players.map((_, i) => i).filter((i) => i !== v.describer && !c.guesses.some((g) => g.seat === i));
  if (isD || mine || real >= v.guessLimit)
    return <Waiting text={isD ? `大家在猜第 ${v.clues.length} 条提示…（还差 ${waitingFor.map(name).join("、") || "—"}）` : mine ? `你${mine.pass ? "这条不猜" : `猜了「${mine.text}」`}，等其他人…` : `这条提示的 ${v.guessLimit} 个名额满了`} deadline={deadline} offset={offset} />;
  const send = async () => {
    const t = text.trim();
    if (!t || room.pending) return;
    if ([...t].length > MAX_GUESS_LEN) return room.setError(`答案最多 ${MAX_GUESS_LEN} 个字`);
    feel("submit");
    if (await room.act({ type: "GUESS", text: t })) setText("");
  };
  return (
    <section className="md-act">
      <p className="md-lead">「{c.text}」——你猜是什么？ <Countdown deadline={deadline} offset={offset} /></p>
      <div className="md-input">
        <ImeInput value={text} onValue={setText} onEnter={send} placeholder="你的答案" />
        <button className="md-primary" disabled={room.pending || !text.trim()} onClick={send}>{room.pending ? "发送中…" : "猜"}</button>
      </div>
      <button className="md-ghost wide" disabled={room.pending} onClick={() => room.act({ type: "PASS" })}>这条先不猜</button>
      {v.guessLimit < v.players.length - 1 && <p className="md-hint">每条提示最多 {v.guessLimit} 人猜（已猜 {real}）。大家的答案收齐后同时揭晓，同时猜中的都得分。</p>}
    </section>
  );
}

function Judge({ room, v, name, deadline, offset }: { room: Room; v: View; name: (i: number) => string; deadline: number | null; offset: number }) {
  const [pick, setPick] = useState<number[]>([]);
  const c = v.clues[v.clues.length - 1];
  const voice = v.mode === "voice";
  const cands = voice ? v.players.map((_, i) => i).filter((i) => i !== v.describer) : c.guesses.filter((g) => !g.pass).map((g) => g.seat);
  const toggle = (i: number) => {
    feel("tap");
    setPick((p) => (p.includes(i) ? p.filter((x) => x !== i) : voice && p.length >= v.guessLimit ? p : [...p, i]));
  };
  const last = v.target !== null && v.clues.length >= v.target;
  return (
    <section className="md-act">
      <p className="md-lead">{voice ? `第 ${v.clues.length} 条提示后，谁说中了「${v.word}」？` : "这些答案和谜底是同一个意思吗？"} <Countdown deadline={deadline} offset={offset} /></p>
      <div className="md-judge">
        {cands.map((i) => {
          const g = c.guesses.find((x) => x.seat === i);
          return (
            <button key={i} className={pick.includes(i) ? "on" : ""} onClick={() => toggle(i)} aria-pressed={pick.includes(i)}>
              <span>{name(i)}</span>
              {g && <q>{g.text}</q>}
              <i>{pick.includes(i) ? "算对" : voice ? "没说中" : "不对"}</i>
            </button>
          );
        })}
      </div>
      <button className={"md-primary wide tap" + (!room.pending ? " feel-can-act" : "")} disabled={room.pending} onClick={() => room.act({ type: "JUDGE", correct: pick }).then((ok) => ok && setPick([]))}>
        {room.pending ? "提交中…" : pick.length ? `确认 ${pick.map(name).join("、")} 猜中` : last ? "都没猜中（提示用完了）" : `都没猜中，给第 ${v.clues.length + 1} 条提示`}
      </button>
      {voice && <p className="md-hint">同一条提示下几个人同时说中，都选上。{v.guessLimit < v.players.length - 1 ? `5 人以上每条提示最多 ${v.guessLimit} 人猜。` : ""}</p>}
    </section>
  );
}

function BadLuck({ room, v, me, name }: { room: Room; v: View; me: number; name: (i: number) => string }) {
  return (
    <section className="md-act">
      <p className="md-lead">这是一张带霉运的词！发一张霉运卡给对手（终局 −1）</p>
      <div className="md-judge">
        {v.players.map((_, i) => i !== me && (
          <button key={i} onClick={() => { feel("stamp"); room.act({ type: "GIVE_BAD_LUCK", target: i }); }}>
            <span>{name(i)}</span><i>{v.score[i]} 分</i>
          </button>
        ))}
      </div>
    </section>
  );
}

function Reveal({ room, v, me, name, deadline, offset }: { room: Room; v: View; me: number; name: (i: number) => string; deadline: number | null; offset: number }) {
  const l = v.last!;
  const ready = v.ready.includes(me);
  const early = l.winners.length > 0 && !l.describerScored;
  const verdict = l.timedOut ? "出题超时" : !l.winners.length ? "没人猜中" : l.describerScored ? "正好猜中！" : "猜得太早了";
  return (
    <section className="md-reveal">
      <div className={"md-reveal-card " + (!l.winners.length ? "miss" : l.describerScored ? "exact" : "early")}>
        <Cat mood={!l.winners.length ? "cursed" : l.describerScored ? "happy" : "idle"} size={78} />
        <span className="md-reveal-verdict">{verdict}</span>
        <b className="md-reveal-word">{l.word}</b>
        <span className="md-reveal-need">要求 {l.target} 条提示{l.at ? ` · 第 ${l.at} 条猜中` : ""}</span>
        <Paws n={l.target} lit={l.at || 0} />
      </div>
      <ul className="md-gains">
        {l.winners.map((w) => <li key={w}><b>{name(w)}</b> 猜中 <em>+{l.at}</em></li>)}
        {l.describerScored && <li><b>{name(l.describer)}</b> 出题正好 <em>+{l.at}</em></li>}
        {early && <li className="sad"><b>{name(l.describer)}</b> 被提前猜中，出题不得分</li>}
        {!l.winners.length && <li className="sad">{l.timedOut ? "出题人太久没给提示，这题作废" : "提示用完了，这题谁都不得分"}</li>}
        {l.badLuckTo !== undefined && <li className="sad"><b>{name(l.badLuckTo)}</b> 收到霉运卡 <em>−1</em></li>}
        {l.replay && <li><b>{name(l.describer)}</b> 一条提示就成功，连庄再出一题！</li>}
      </ul>
      <div className="md-reveal-clues">{l.clues.map((c, i) => <span key={i}>{i + 1}. {c.text || "（语音）"}</span>)}</div>
      {me !== l.describer && !l.timedOut && l.clues.length > 0 && !v.vote && !v.cursedThisTurn && (
        <div className="md-curse-pick">
          <small>谜底揭晓了：觉得哪条提示和谜底无关？点它发起质疑（过半数同意，出题人拿走诅咒 −{CURSE_PENALTY}）</small>
          <div>
            {l.clues.map((c, i) => (
              <button key={i} className="md-ghost" disabled={room.pending} onClick={() => room.act({ type: "CALL_VOTE", kind: "curse", clue: i })}>🐈‍⬛ 第 {i + 1} 条「{c.text || "语音"}」</button>
            ))}
          </div>
        </div>
      )}
      <button className="md-primary wide" disabled={ready || room.pending} onClick={() => room.act({ type: "NEXT" })}>
        {ready ? (v.vote ? "等质疑投票结束…" : `等其他人（${v.ready.length}/${v.players.length}）`) : "继续"} <Countdown deadline={deadline} offset={offset} />
      </button>
    </section>
  );
}

function Final({ room, v, me, host, name }: { room: Room; v: View; me: number; host: boolean; name: (i: number) => string }) {
  const order = v.players.map((_, i) => i).sort((a, b) => v.finals[b] - v.finals[a]);
  const top = v.finals[order[0]];
  const winners = order.filter((i) => v.finals[i] === top);
  const rank = (i: number) => 1 + order.filter((j) => v.finals[j] > v.finals[i]).length;
  const won = winners.includes(me);
  useEffect(() => { feel(won ? "win" : "lose"); }, []);
  const best = (f: (i: number) => number) => {
    const all = v.players.map((_, i) => i);
    const m = Math.max(...all.map(f));
    return m > 0 ? all.filter((i) => f(i) === m) : [];
  };
  const titles = [
    { t: "心灵感应", d: "出题正好猜中拿分最多", who: best((i) => v.stats[i].asDescriber) },
    { t: "读心猫", d: "猜词拿分最多", who: best((i) => v.stats[i].asGuesser) },
    { t: "藏不住的话", d: "最常被提前猜中", who: best((i) => v.stats[i].early) },
    { t: "霉运缠身", d: "霉运卡最多", who: best((i) => v.badLuck[i]) },
    ...(v.curse !== null ? [{ t: "黑猫诅咒", d: "最后诅咒在他手里", who: [v.curse] }] : []),
  ].filter((x) => x.who.length);
  const podium = [order[1], order[0], order[2]].filter((x) => x !== undefined);
  return (
    <main className="md-app md-final">
      <Sky moon={false} />
      <div className="md-confetti" aria-hidden="true">{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ left: `${(i * 41) % 100}%`, animationDelay: `${(i % 6) * 0.35}s` }} />)}</div>
      <header className="md-top"><a className="md-back inline" href="/">‹</a><div className="md-turn">最终结算</div><div className="md-mode-tag">{v.totalTurns} 题</div></header>
      <section className="md-crown feel-win-celebrate">
        <p className="md-crown-kicker">{won ? "黑猫认可了你" : "本局赢家"}</p>
        <h2>{winners.map(name).join("、")}</h2>
      </section>
      <section className="md-podium">
        {podium.map((i) => (
          <div key={i} className={"md-pod r" + rank(i) + (i === me ? " me" : "")}>
            {rank(i) === 1 && <Cat mood="happy" size={74} />}
            <b className="md-pod-name">{name(i)}</b>
            <span className="md-pod-score">{v.finals[i]}<small>分</small></span>
            <div className="md-pod-step">{rank(i)}</div>
          </div>
        ))}
      </section>
      {titles.length > 0 && (
        <ul className="md-titles">
          {titles.map((x) => (
            <li key={x.t}><b>{x.t}</b><span>{x.who.map(name).join("、")}</span><small>{x.d}</small></li>
          ))}
        </ul>
      )}
      <table className="md-table">
        <thead><tr><th>玩家</th><th>出题</th><th>猜词</th><th>扣分</th><th>总分</th></tr></thead>
        <tbody className="feel-stagger">
          {order.map((i, idx) => (
            <tr key={i} style={staggerStyle(idx)} className={i === me ? "me" : ""}>
              <td><span className="md-rank">{rank(i)}</span>{name(i)}</td>
              <td>{v.stats[i].asDescriber}</td>
              <td>{v.stats[i].asGuesser}</td>
              <td>{v.badLuck[i] || v.curse === i ? "−" + (v.badLuck[i] + (v.curse === i ? CURSE_PENALTY : 0)) : "—"}{v.zeroed.includes(i) && <small> 曾清零</small>}</td>
              <td><b><RollingNumber value={v.finals[i]} /></b></td>
            </tr>
          ))}
        </tbody>
      </table>
      <details className="md-card md-history">
        <summary>回看所有题目（{v.log.length}）</summary>
        <ol>
          {v.log.map((l, i) => (
            <li key={i}>
              <b>{l.word}</b><small>（{name(l.describer)} 出题 · 要求 {l.target} 条）</small>
              <span>{l.clues.map((c) => c.text || "语音").join(" → ") || "—"}</span>
              <em>{l.timedOut ? "超时作废" : l.winners.length ? `${l.winners.map(name).join("、")} 第 ${l.at} 条猜中${l.describerScored ? " · 正好" : " · 提前"}` : "没人猜中"}</em>
            </li>
          ))}
        </ol>
      </details>
      <div className="md-dock">
        {host && <button className="md-primary" disabled={room.pending} onClick={() => room.act({ type: "REMATCH" })}>再来一局</button>}
        <a className="md-secondary as-btn" href="/">回大厅</a>
      </div>
      {!host && <p className="md-hint center">等房主开下一局</p>}
    </main>
  );
}
