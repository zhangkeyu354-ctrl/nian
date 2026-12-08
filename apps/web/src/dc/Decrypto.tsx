import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { useSeenSync } from "../seen.ts";
import { HostKickList } from "../KickButton.tsx";
import { feel } from "../drawing/feel.ts";
import { PhaseTransition, staggerStyle, toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import type { DCSnapshot } from "../../../../packages/shared/src/dc-protocol.ts";
import { MAX_ROUNDS, TEAM_NAMES, CLUE_MAX, type Team, type DCView } from "../../../../packages/decrypto/src/index.ts";
import { useDCRoom } from "./dc-net.ts";
import "./dc.css";

type Room = ReturnType<typeof useDCRoom>;
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
const other = (t: Team) => (1 - t) as Team;
const TC = ["white", "black"] as const;

export function Decrypto(credentials: { code?: string; token?: string } = {}) {
  const room = useDCRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  const words = s?.view ? s.view.myWords : [];
  useSeenSync("dc", { code: s?.code, seated: s?.mySeat != null, inGame: !!s?.view && s.view.phase !== "FINISHED" }, words, (ids) => room.act({ type: "SEEN", ids }));
  const [name, setName] = useState(() => storage.get("dc:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); storage.set("dc:name", n); };
  if (!s || s.mySeat === null) {
    return tokenRoomView(room, "dc", !!credentials.code, "dc-primary", (
      <main className="dc-app dc-start">
        <a className="dc-back" href="/">‹ 大厅</a>
        <header className="dc-brand"><Logo /><small className="dc-en">DECRYPTO</small><p>4–8 人 · 两队对抗 · 传情报 & 截情报</p></header>
        <Machine />
        <section className="dc-card dc-form">
          <label>昵称<input value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的代号" /></label>
          {s && s.mySeat === null ? (
            <button className="dc-primary" disabled={room.pending} onClick={() => room.claim(name)}>入座 {s.code}</button>
          ) : (
            <>
              <button className="dc-primary" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>
              <div className="dc-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button>
              </div>
            </>
          )}
          {room.error && <p className="dc-error">{room.error}</p>}
        </section>
        <Rules />
      </main>
    ));
  }
  return tokenRoomView(room, "dc", !!credentials.code, "dc-secondary", s.view ? <Game room={room} s={s} v={s.view} /> : <Lobby room={room} s={s} />, ".dc-top, .dc-brand.small");
}

function Logo({ small }: { small?: boolean }) {
  return <h1 className={"dc-logo" + (small ? " small" : "")} aria-label="截码战">{"截码战".split("").map((c, i) => <span key={i}>{c}</span>)}</h1>;
}
function Machine() {
  return (
    <div className="dc-machine" aria-hidden="true">
      <div className="dc-screen"><span>3</span><span>1</span><span>4</span></div>
      <div className="dc-knobs"><i /><i /><i /><i /></div>
    </div>
  );
}

function Rules() {
  return (
    <details className="dc-card dc-rules">
      <summary>怎么玩</summary>
      <ol>
        <li>分成<b>白队</b>和<b>黑队</b>（每队至少 2 人）。每队有 4 个只有自己队能看到的<b>关键词</b>，编号 1–4。</li>
        <li>每轮每队轮流出一名<b>加密者</b>，他会拿到一张 3 位<b>密码</b>（如 3-1-4，数字不重复），然后写 3 条线索，按顺序分别暗示对应编号的关键词。</li>
        <li>队友根据线索猜出密码（<b>解码</b>）。猜错 → 本队得 1 枚<b>失误</b>标记。</li>
        <li>从第 2 轮起，对手也会根据你们以前的所有线索猜你们的密码（<b>截获</b>）。猜对 → 对手得 1 枚<b>截获</b>标记。</li>
        <li>所有线索和揭晓的密码都是公开的，会自动记进「情报记录」。线索要让队友懂、又不能让对手看穿！</li>
        <li>先拿到 <b>2 枚截获</b>的队获胜；先拿到 <b>2 枚失误</b>的队落败。</li>
        <li>两队同时达成，或 {MAX_ROUNDS} 轮后仍没分出胜负：按「截获 − 失误」比分；还平就各自猜对方的 4 个关键词，猜中多的赢。</li>
        <li>加密者不能说话、不能做手势，只能写线索；线索不能是关键词本身，也不能用关键词的读音、拼写或数字位置。</li>
      </ol>
    </details>
  );
}

function Lobby({ room, s }: { room: Room; s: DCSnapshot }) {
  const me = s.players[s.mySeat!];
  const host = s.hostId === me.id;
  const full = s.players.length === s.settings.count;
  const teamsOk = [0, 1].every((t) => s.players.filter((p) => p.team === t).length >= 2);
  const allReady = full && teamsOk && s.players.every((p) => p.ready);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=dc&room=" + s.code); setCopied(true); toast("已复制邀请链接", "success"); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  return (
    <main className="dc-app dc-lobby">
      <a className="dc-back" href="/">‹ 大厅</a>
      <header className="dc-brand small">
        <Logo small />
        <button className="dc-code" onClick={share}><span>房间号</span><b>{s.code}</b><small>{copied ? "已复制链接" : "点击复制邀请链接"}</small></button>
      </header>
      <section className="dc-card">
        <div className="dc-row-head">
          <h2>入座 {s.players.length}/{s.settings.count}</h2>
          {host && (
            <div className="dc-stepper">
              <button disabled={s.settings.count <= Math.max(4, s.players.length)} onClick={() => room.act({ type: "SET_SETTINGS", count: s.settings.count - 1 })} aria-label="减少人数">−</button>
              <span>{s.settings.count} 人</span>
              <button disabled={s.settings.count >= 8} onClick={() => room.act({ type: "SET_SETTINGS", count: s.settings.count + 1 })} aria-label="增加人数">+</button>
            </div>
          )}
        </div>
        <div className="dc-mode">
          <div className="dc-mode-txt"><b>词库难度</b><small>{s.settings.mix ? "混合：标准词和进阶词混在一起抽" : s.settings.hard ? "进阶：抽象概念、典故神话、成语，线索更难给" : "标准：日常常见词，适合新手"}</small></div>
          {host ? (
            <div className="dc-seg" role="radiogroup" aria-label="词库难度">
              <button className={!s.settings.hard && !s.settings.mix ? "on" : ""} aria-pressed={!s.settings.hard && !s.settings.mix} onClick={() => room.act({ type: "SET_SETTINGS", hard: false, mix: false })}>标准</button>
              <button className={s.settings.hard && !s.settings.mix ? "on" : ""} aria-pressed={!!s.settings.hard && !s.settings.mix} onClick={() => room.act({ type: "SET_SETTINGS", hard: true, mix: false })}>进阶</button>
              <button className={s.settings.mix ? "on" : ""} aria-pressed={!!s.settings.mix} onClick={() => room.act({ type: "SET_SETTINGS", mix: true })}>混合</button>
            </div>
          ) : (
            <span className={"dc-mode-tag" + (s.settings.hard || s.settings.mix ? " hard" : "")}>{s.settings.mix ? "混合" : s.settings.hard ? "进阶" : "标准"}</span>
          )}
        </div>
        <div className="dc-teams">
          {([0, 1] as Team[]).map((t) => {
            const list = s.players.filter((p) => p.team === t);
            return (
              <div key={t} className={"dc-team-col " + TC[t]}>
                <h3><TeamBadge t={t} />{TEAM_NAMES[t]}<small>{list.length} 人</small></h3>
                <ul>
                  {list.map((p) => (
                    <li key={p.id} className={p.ready ? "ready" : ""}>
                      <span className="nm">{p.name}{p.id === s.hostId && <em>房主</em>}{p.id === me.id && <em className="me">我</em>}</span>
                      <span className="st">{p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>
                    </li>
                  ))}
                  {!list.length && <li className="empty">还没有人</li>}
                </ul>
                {me.team !== t && <button className="dc-ghost" disabled={room.pending} onClick={() => room.act({ type: "TEAM", team: t })}>加入{TEAM_NAMES[t]}</button>}
              </div>
            );
          })}
        </div>
        {host && <button className="dc-ghost wide" disabled={room.pending || s.players.length < 2} onClick={() => room.act({ type: "SHUFFLE_TEAMS" })}>随机分队</button>}
        {!teamsOk && full && <p className="dc-note">每队至少要 2 人才能开始</p>}
        {host && <HostKickList players={s.players} me={me.id} onKick={(id) => room.act({ type: "KICK", target: s.players.findIndex((p) => p.id === id) })} />}
      </section>
      <div className="dc-dock dc-dock-lobby">
        <button className={me.ready ? "dc-secondary" : "dc-primary"} disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
        {host && <button className="dc-primary" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : !full ? "人还没齐" : !teamsOk ? "分队未满足" : "等大家准备"}</button>}
        <button className="dc-ghost" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开</button>
      </div>
      {room.error && <p className="dc-error">{room.error}</p>}
      <Rules />
    </main>
  );
}

function TeamBadge({ t }: { t: Team }) {
  return <i className={"dc-badge " + TC[t]} aria-hidden="true" />;
}
function Tokens({ n, kind }: { n: number; kind: "int" | "miss" }) {
  return (
    <span className={"dc-tokens " + kind} title={kind === "int" ? "截获" : "失误"}>
      {[0, 1].map((i) => <i key={i} className={i < n ? "on" : ""} />)}
    </span>
  );
}

function Countdown({ deadline, offset, total }: { deadline: number | null; offset: number; total: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - (now + offset)) / 1000));
  return (
    <span className={"dc-timer" + (left <= 10 ? " low" : "")}>
      <svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" /><circle className="arc" cx="18" cy="18" r="15" style={{ strokeDasharray: `${(left / total) * 94.2} 94.2` }} /></svg>
      <b>{left}</b>
    </span>
  );
}

function SandBar({ deadline, offset, text }: { deadline: number | null; offset: number; text: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - (now + offset)) / 1000));
  return (
    <div className={"dc-sand" + (left <= 10 ? " urgent" : "")} role="status">
      <Countdown deadline={deadline} offset={offset} total={180} />
      <span>{text}</span>
    </div>
  );
}

const phaseTitle: Record<DCView["phase"], string> = { CLUE: "加密", GUESS: "解码 · 截获", RESULT: "揭晓", TIEBREAK: "猜词决胜", FINISHED: "终局" };

function Game({ room, s, v }: { room: Room; s: DCSnapshot; v: DCView }) {
  const me = s.mySeat!;
  const host = s.hostId === s.players[me]?.id;
  const t = v.myTeam;
  const [sheet, setSheet] = useState(false);
  const guesses = useGuesses(s.code, v);
  const enc = v.teams[t].encryptor === me;
  const isMyTurn =
    (v.phase === "CLUE" && enc && !v.teams[t].clueDone) ||
    (v.phase === "GUESS" && ((!enc && !v.teams[t].done.decode) || (v.needIntercept && !v.teams[t].done.intercept))) ||
    (v.phase === "TIEBREAK" && !v.myTiebreakDone);
  const topRef = useRef<HTMLElement>(null);
  const { turnFlash } = useTurnAlert(isMyTurn, { bannerRef: topRef });
  return (
    <main className={"dc-app dc-game team-" + TC[t] + " phase-" + v.phase.toLowerCase()}>
      <header ref={topRef} className={"dc-top" + (turnFlash ? " feel-turn-flash" : "")}>
        <a className="dc-back inline" href="/">‹</a>
        <div className="dc-round"><b>第 {v.round}/{MAX_ROUNDS} 轮</b><span>{phaseTitle[v.phase]}</span></div>
        <div className="dc-score">
          {([0, 1] as Team[]).map((k) => (
            <div key={k} className={"dc-score-team " + TC[k] + (k === t ? " mine" : "")}>
              <span className="lbl"><TeamBadge t={k} />{k === t ? "我队" : "对手"}</span>
              <span className="row"><em>截获</em><Tokens n={v.teams[k].intercepts} kind="int" /></span>
              <span className="row"><em>失误</em><Tokens n={v.teams[k].misses} kind="miss" /></span>
            </div>
          ))}
        </div>
      </header>
      <Keywords v={v} />
      {v.phase !== "FINISHED" && (
        <button className="dc-notes-btn" onClick={() => { feel("page"); setSheet(true); }}>
          <NotesIcon />情报记录<small>{v.teams[0].log.length ? `已揭晓 ${v.teams[0].log.length} 轮` : "暂无"}</small>
        </button>
      )}
      {room.error && <p className="dc-error" onClick={() => room.setError("")}>{room.error}</p>}
      <PhaseTransition phaseKey={`${v.round}-${v.phase}`}>
        {v.phase === "CLUE" && <CluePhase key={"c" + v.round} room={room} v={v} me={me} s={s} />}
        {v.phase === "GUESS" && <GuessPhase room={room} v={v} me={me} s={s} />}
        {v.phase === "RESULT" && <ResultPhase room={room} v={v} me={me} s={s} />}
        {v.phase === "TIEBREAK" && <Tiebreak room={room} v={v} s={s} guesses={guesses[0]} />}
        {v.phase === "FINISHED" && <Final room={room} v={v} host={host} />}
      </PhaseTransition>
      {sheet && <NotesSheet v={v} guesses={guesses} onClose={() => setSheet(false)} />}
    </main>
  );
}

function NotesIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></svg>;
}

/** 我队的 4 个关键词：始终在屏幕上方 */
function Keywords({ v }: { v: DCView }) {
  return (
    <section className={"dc-keys " + TC[v.myTeam]} aria-label="我队关键词">
      {v.myWords.map((w, i) => (
        <div key={i} className="dc-key"><span className="n">{i + 1}</span><b>{w}</b></div>
      ))}
    </section>
  );
}

/** 我对对手 4 个关键词的私人猜测，只存在本机（官方记录纸上的「猜词」栏） */
function useGuesses(code: string, v: DCView) {
  const key = `dc:guess:${code}:${v.myWords.join("|")}`;
  const [g, setG] = useState<string[]>(() => { try { const x = JSON.parse(localStorage.getItem(key) ?? "null"); return Array.isArray(x) && x.length === 4 ? x : ["", "", "", ""]; } catch { return ["", "", "", ""]; } });
  const set = (i: number, val: string) => setG((cur) => { const n = cur.slice(); n[i] = val.slice(0, 12); try { localStorage.setItem(key, JSON.stringify(n)); } catch {} return n; });
  return [g, set] as const;
}

function name(v: DCView, seat: number) { return v.players[seat]?.name ?? "?"; }

function CluePhase({ room, v, me, s }: { room: Room; v: DCView; me: number; s: DCSnapshot }) {
  const t = v.myTeam;
  const mine = v.teams[t];
  const enc = mine.encryptor === me;
  const draftKey = `dc:clue:${v.round}:${v.myWords.join("")}`;
  const [clues, setClues] = useState<string[]>(() => { try { const x = JSON.parse(sessionStorage.getItem(draftKey) ?? "null"); return Array.isArray(x) && x.length === 3 ? x : ["", "", ""]; } catch { return ["", "", ""]; } });
  const set = (i: number, val: string) => { const n = clues.slice(); n[i] = val.slice(0, CLUE_MAX); setClues(n); try { sessionStorage.setItem(draftKey, JSON.stringify(n)); } catch {} };
  const ok = clues.every((c) => c.trim());
  const dup = clues.some((c) => c.trim() && v.myWords.some((w) => c.includes(w)));
  const past = notesFor(v, t);
  const sand = (
    <SandBar
      deadline={s.deadline}
      offset={room.offset.current}
      text={mine.clueDone ? "我队已交，对手沙漏 3 分钟" : "对手已交线索，3 分钟内必须提交，超时线索为空"}
    />
  );
  if (enc && v.myCode && !mine.clueDone) {
    return (
      <section className="dc-stage">
        <div className="dc-card dc-enc">
          <p className="dc-kicker">你是本轮的<b>加密者</b> · 只有你能看到密码</p>
          <div className="dc-code-card">{v.myCode.map((d, i) => <span key={i} style={{ ["--i" as any]: i }}>{d}</span>)}</div>
          {sand}
          <ul className="dc-clue-form">
            {v.myCode.map((d, i) => {
              const used = past[d - 1];
              const again = clues[i].trim() && used.includes(clues[i].trim());
              return (
                <li key={i}>
                  <span className="dc-target"><i>{d}</i>{v.myWords[d - 1]}{used.length > 0 && <span className="dc-used">已用：{used.map((u, k) => <em key={k}>{u}</em>)}</span>}</span>
                  <input value={clues[i]} maxLength={CLUE_MAX} onChange={(e) => set(i, e.target.value)} placeholder={`线索 ${i + 1}`} enterKeyHint={i < 2 ? "next" : "done"} />
                  {again && <small className="dc-note warn">这条以前给过，对手很容易截获</small>}
                </li>
              );
            })}
          </ul>
          {dup && <p className="dc-note warn">线索里不能直接写关键词</p>}
          <p className="dc-note">线索按密码顺序发给队友。写完别出声，等大家猜。</p>
        </div>
        <div className="dc-dock">
          <button className={"dc-primary tap" + (ok && !dup && !room.pending ? " feel-can-act" : "")} disabled={!ok || dup || room.pending} onClick={() => { feel("submit"); room.act({ type: "CLUE", clues }); }}>{room.pending ? "提交中…" : "发送情报"}</button>
        </div>
      </section>
    );
  }
  return (
    <section className="dc-stage">
      <div className="dc-card dc-wait">
        {([t, other(t)] as Team[]).map((k) => (
          <div key={k} className={"dc-wait-row " + TC[k]}>
            <TeamBadge t={k} />
            <span>{k === t ? "我队" : "对手"}加密者 <b>{name(v, v.teams[k].encryptor)}</b>{k === t && v.teams[k].encryptor === me ? "（你）" : ""}</span>
            <em className={v.teams[k].clueDone ? "done" : "busy"}>{v.teams[k].clueDone ? "已写好" : "加密中…"}</em>
          </div>
        ))}
        {sand}
        {mine.clueDone && mine.clues && <ClueList clues={mine.clues} />}
        <p className="dc-note">趁现在翻翻「情报记录」，回顾对手以前的线索。</p>
      </div>
    </section>
  );
}

function ClueList({ clues, code, words }: { clues: string[]; code?: number[] | null; words?: string[] }) {
  return (
    <ol className="dc-clues">
      {clues.map((c, i) => (
        <li key={i}>
          <span className={"q" + (c.trim() ? "" : " empty")}>{c.trim() || "（超时未交）"}</span>
          {code && <i className="d">{code[i]}</i>}
          {code && words && <small>{words[code[i] - 1]}</small>}
        </li>
      ))}
    </ol>
  );
}

/** 3 条线索 × 4 个数字按钮；同一个数字只能用一次 */
function Picker({ clues, guess, disabled, onChange, labels }: { clues: string[]; guess: number[]; disabled: boolean; onChange: (g: number[]) => void; labels?: string[] }) {
  const pick = (row: number, d: number) => {
    if (disabled) return;
    feel("tap");
    const g = guess.map((x) => (x === d ? 0 : x));
    g[row] = guess[row] === d ? 0 : d;
    onChange(g);
  };
  return (
    <ul className="dc-picker">
      {clues.map((c, r) => (
        <li key={r}>
          <span className={"q" + (c.trim() ? "" : " empty")}>{c.trim() || "（超时未交）"}</span>
          <span className="ds">
            {[1, 2, 3, 4].map((d) => (
              <button key={d} className={guess[r] === d ? "on" : guess.includes(d) ? "used" : ""} disabled={disabled} onClick={() => pick(r, d)} aria-label={`线索 ${r + 1} 选 ${d}${labels ? " " + labels[d - 1] : ""}`}>
                {d}{labels && <small>{labels[d - 1]}</small>}
              </button>
            ))}
          </span>
        </li>
      ))}
    </ul>
  );
}

function GuessPhase({ room, v, me, s }: { room: Room; v: DCView; me: number; s: DCSnapshot }) {
  const t = v.myTeam, o = other(t);
  const enc = v.teams[t].encryptor === me;
  const [tab, setTab] = useState<"decode" | "intercept">(enc && v.needIntercept ? "intercept" : "decode");
  const done = v.teams[t].done;
  const myAllDone = done.decode && done.intercept;
  // 本队草稿是队友共享的：本地先改，再同步给服务器
  const [local, setLocal] = useState<{ decode: number[]; intercept: number[] }>(v.draft);
  const editing = useRef(0);
  useEffect(() => { if (Date.now() - editing.current > 1200) setLocal(v.draft); }, [v.draft.decode.join(), v.draft.intercept.join()]);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const send = (a: Parameters<Room["act"]>[0]) => { queue.current = queue.current.then(async () => {
    let r: unknown = null;
    for (let k = 0; k < 40 && (r = await room.act(a)) === null; k++) await new Promise((res) => setTimeout(res, 60));
    if (r === false && a.type === "DRAFT") room.setError(""); // 草稿同步失败（多半是队友刚锁定）不打扰玩家
  }); };
  const change = (kind: "decode" | "intercept", g: number[]) => {
    editing.current = Date.now();
    setLocal((x) => ({ ...x, [kind]: g }));
    send({ type: "DRAFT", kind, guess: g });
  };
  const submit = (kind: "decode" | "intercept") => { feel("submit"); send({ type: "GUESS", kind, guess: local[kind] }); };
  const full = (g: number[]) => g.every((x) => x > 0);
  const waitOpp = !v.teams[o].done.decode || !v.teams[o].done.intercept;
  return (
    <section className="dc-stage">
      <SandBar
        deadline={s.deadline}
        offset={room.offset.current}
        text={myAllDone ? "我队已提交，对手沙漏 3 分钟" : "对手已提交，3 分钟内锁定答案，超时按空答案处理"}
      />
      {v.needIntercept && (
        <div className="dc-tabs" role="tablist">
          <button className={tab === "decode" ? "on" : ""} onClick={() => setTab("decode")}>解码我队{done.decode && <i className="ok" />}</button>
          <button className={tab === "intercept" ? "on" : ""} onClick={() => setTab("intercept")}>截获对手{done.intercept && <i className="ok" />}</button>
        </div>
      )}
      {tab === "decode" ? (
        <div className={"dc-card dc-guess " + TC[t]}>
          <h3><TeamBadge t={t} />我队情报 <small>加密者：{name(v, v.teams[t].encryptor)}</small></h3>
          {enc ? (
            <>
              <ClueList clues={v.teams[t].clues ?? []} code={v.myCode} words={v.myWords} />
              <p className="dc-note">你是加密者，不能参与解码。保持安静，看队友猜！</p>
            </>
          ) : (
            <>
              <Picker clues={v.teams[t].clues ?? []} guess={local.decode} disabled={done.decode} onChange={(g) => change("decode", g)} labels={v.myWords} />
              <p className="dc-note">{done.decode ? "已锁定答案" : "队友看到的是同一份答案，谁都可以改，商量好再锁定。"}</p>
            </>
          )}
        </div>
      ) : (
        <div className={"dc-card dc-guess " + TC[o]}>
          <h3><TeamBadge t={o} />对手情报 <small>加密者：{name(v, v.teams[o].encryptor)}</small></h3>
          <Picker clues={v.teams[o].clues ?? []} guess={local.intercept} disabled={done.intercept} onChange={(g) => change("intercept", g)} />
          <PastFor v={v} team={o} />
          <p className="dc-note">{done.intercept ? "已锁定截获答案" : "对照对手以前的线索，猜猜这次密码是多少。全队共用一份答案。"}</p>
        </div>
      )}
      <div className="dc-dock">
        {tab === "decode" && !enc && <button className={"dc-primary tap" + (!done.decode && full(local.decode) && !room.pending ? " feel-can-act" : "")} disabled={done.decode || !full(local.decode) || room.pending} onClick={() => submit("decode")}>{room.pending ? "提交中…" : done.decode ? "解码已锁定" : full(local.decode) ? `锁定解码 ${local.decode.join("-")}` : "给每条线索选一个数字"}</button>}
        {tab === "intercept" && <button className={"dc-primary tap" + (!done.intercept && full(local.intercept) && !room.pending ? " feel-can-act" : "")} disabled={done.intercept || !full(local.intercept) || room.pending} onClick={() => submit("intercept")}>{room.pending ? "提交中…" : done.intercept ? "截获已锁定" : full(local.intercept) ? `锁定截获 ${local.intercept.join("-")}` : "给每条线索选一个数字"}</button>}
        {tab === "decode" && enc && <p className="dc-auto">{done.decode ? "队友已锁定" : "等队友解码…"}{v.needIntercept && !done.intercept && " · 你可以去帮忙截获"}</p>}
        <p className="dc-auto small">{waitOpp ? "对手还在思考" : "对手已全部锁定"}</p>
      </div>
    </section>
  );
}

/** 对手以前的线索，按编号分组（截获时参考） */
function PastFor({ v, team }: { v: DCView; team: Team }) {
  const cols = notesFor(v, team);
  if (!cols.some((c) => c.length)) return <p className="dc-note">第一次截获：对手还没有已知线索，靠感觉吧！</p>;
  return (
    <div className="dc-mini-notes">
      {cols.map((c, i) => <div key={i}><b>{i + 1}</b>{c.length ? c.map((x, k) => <span key={k}>{x}</span>) : <span className="none">—</span>}</div>)}
    </div>
  );
}
function notesFor(v: DCView, team: Team) {
  const cols: string[][] = [[], [], [], []];
  v.teams[team].log.forEach((r) => r.code.forEach((d, i) => {
    const c = r.clues[i]?.trim();
    if (c) cols[d - 1].push(c);
  }));
  return cols;
}

function ResultPhase({ room, v, me, s }: { room: Room; v: DCView; me: number; s: DCSnapshot }) {
  const t = v.myTeam;
  const ready = v.nextReady.includes(me);
  useEffect(() => {
    const mine = v.teams[t].log.at(-1), opp = v.teams[other(t)].log.at(-1);
    if (opp?.interceptOk) feel("win");
    else if (mine && (!mine.decodeOk || mine.interceptOk)) feel("lose");
    else feel("stamp");
  }, []);
  return (
    <section className="dc-stage">
      {([t, other(t)] as Team[]).map((k) => {
        const r = v.teams[k].log.at(-1)!;
        return (
          <div key={k} className={"dc-card dc-result " + TC[k]} style={{ ["--d" as any]: k === t ? 0 : 1 }}>
            <h3><TeamBadge t={k} />{k === t ? "我队" : "对手"}的情报</h3>
            <ClueList clues={r.clues} code={r.code} words={k === t ? v.myWords : undefined} />
            <div className="dc-verdicts">
              <div className={"dc-verdict " + (r.decodeOk ? "good" : "bad")}>
                <span>{k === t ? "我队" : "对手"}解码</span>
                {r.decodeTimeout || r.decode?.every((x) => x === 0) ? <b className="dc-timeout-tag">超时</b> : <b>{r.decode?.join("-")}</b>}
                <em>{r.decodeOk ? "正确" : "失误 +1"}</em>
              </div>
              {r.intercept ? (
                <div className={"dc-verdict " + (r.interceptOk ? "steal" : "safe")}>
                  <span>{k === t ? "对手" : "我队"}截获</span>
                  {r.interceptTimeout || r.intercept.every((x) => x === 0) ? <b className="dc-timeout-tag">超时</b> : <b>{r.intercept.join("-")}</b>}
                  <em>{r.interceptOk ? "截获 +1" : "没截到"}</em>
                </div>
              ) : <div className="dc-verdict none"><span>截获</span><em>第 1 轮不截获</em></div>}
            </div>
          </div>
        );
      })}
      <div className="dc-dock">
        <button className={ready ? "dc-secondary" : "dc-primary"} disabled={ready || room.pending} onClick={() => room.act({ type: "NEXT_ROUND" })}>{ready ? `等其他人（${v.nextReady.length}/${v.players.length}）` : "继续"}</button>
        <Countdown deadline={s.deadline} offset={room.offset.current} total={180} />
      </div>
      {v.nextReady.length < v.players.length && (
        <p className="dc-wait-list">还在看：{v.players.map((p, i) => (v.nextReady.includes(i) ? "" : p.name)).filter(Boolean).join("、")}　· 大家都点「继续」才进入下一轮，3 分钟后自动继续</p>
      )}
    </section>
  );
}

function Tiebreak({ room, v, s, guesses }: { room: Room; v: DCView; s: DCSnapshot; guesses: string[] }) {
  const o = other(v.myTeam);
  const [g, setG] = useState(() => guesses.slice());
  const cols = notesFor(v, o);
  return (
    <section className="dc-stage">
      <div className="dc-card dc-tie">
        <h3>猜词决胜<Countdown deadline={s.deadline} offset={room.offset.current} total={180} /></h3>
        <p className="dc-note">{v.endReason}。全队商量，猜出对手的 4 个关键词（按编号）。任何一名队员提交即可，猜中多的队获胜；3 分钟内没提交的队算全部猜错。</p>
        <ul className="dc-tie-form">
          {cols.map((c, i) => (
            <li key={i}>
              <span className="n">{i + 1}</span>
              <div><small>{c.join(" · ") || "（没有线索）"}</small><input value={g[i]} maxLength={12} disabled={v.myTiebreakDone} onChange={(e) => { const n = g.slice(); n[i] = e.target.value; setG(n); }} placeholder="你猜的关键词" /></div>
            </li>
          ))}
        </ul>
      </div>
      <div className="dc-dock">
        <button className="dc-primary" disabled={v.myTiebreakDone || g.some((x) => !x.trim()) || room.pending} onClick={() => room.act({ type: "TIEBREAK", words: g })}>{v.myTiebreakDone ? "已提交，等对手" : "提交猜词"}</button>
      </div>
    </section>
  );
}

function NotesSheet({ v, onClose, guesses }: { v: DCView; onClose: () => void; guesses: readonly [string[], (i: number, val: string) => void] }) {
  const [team, setTeam] = useState<Team>(other(v.myTeam));
  return (
    <div className="dc-sheet-layer" onClick={onClose}>
      <div className="dc-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="dc-sheet-head">
          <div className="dc-tabs">
            <button className={team === v.myTeam ? "on" : ""} onClick={() => setTeam(v.myTeam)}>我队记录</button>
            <button className={team !== v.myTeam ? "on" : ""} onClick={() => setTeam(other(v.myTeam))}>对手记录</button>
          </div>
          <button className="dc-close" onClick={onClose} aria-label="关闭">×</button>
        </div>
        <NotesGrid v={v} team={team} words={team === v.myTeam ? v.myWords : null} guesses={team === v.myTeam ? undefined : guesses} />
        {team !== v.myTeam && <p className="dc-note">点「？」处可以写下你对对手关键词的猜测，只有你自己看得到，决胜时会自动填好。</p>}
      </div>
    </div>
  );
}

function NotesGrid({ v, team, words, guesses }: { v: DCView; team: Team; words: string[] | null; guesses?: readonly [string[], (i: number, val: string) => void] }) {
  const cols = notesFor(v, team);
  const log = v.teams[team].log;
  return (
    <div className={"dc-notes " + TC[team]}>
      <div className="dc-notes-cols">
        {cols.map((c, i) => (
          <div key={i} className="col">
            <header><i>{i + 1}</i>{words ? <b>{words[i]}</b> : guesses ? <input className="dc-guess-in" value={guesses[0][i]} maxLength={12} onChange={(e) => guesses[1](i, e.target.value)} placeholder="？" aria-label={`猜对手 ${i + 1} 号词`} /> : <b className="unk">？</b>}</header>
            {c.map((x, k) => <span key={k}>{x}</span>)}
          </div>
        ))}
      </div>
      {log.length > 0 && (
        <table className="dc-notes-log">
          <thead><tr><th>轮</th><th>线索</th><th>密码</th><th>解/截</th></tr></thead>
          <tbody>
            {log.map((r, i) => {
              const decTo = r.decodeTimeout || r.decode?.every((x) => x === 0);
              const intTo = r.interceptTimeout || (!!r.intercept && r.intercept.every((x) => x === 0));
              return (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>{r.clues.map((c) => c.trim() || "（超时未交）").join(" / ")}</td>
                  <td className="code">{r.code.join("")}</td>
                  <td>
                    <i className={r.decodeOk ? "ok" : "x"}>{decTo ? "超时" : r.decodeOk ? "✓" : "✗"}</i>
                    {r.intercept && <i className={r.interceptOk ? "steal" : "safe"}>{intTo ? "超时" : r.interceptOk ? "截" : "–"}</i>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {!log.length && <p className="dc-note">还没有揭晓过的情报</p>}
    </div>
  );
}

function Final({ room, v, host }: { room: Room; v: DCView; host: boolean }) {
  const t = v.myTeam;
  const won = v.winner === t, draw = v.winner === null;
  useEffect(() => { feel(won ? "win" : draw ? "stamp" : "lose"); }, []);
  return (
    <section className="dc-stage dc-final">
      <div className={"dc-banner " + (draw ? "draw" : won ? "win feel-win-celebrate" : "lose")}>
        {won && <span className="dc-confetti" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <i key={i} style={{ ["--i" as any]: i }} />)}</span>}
        {!draw && <img className="dc-end-art" src={`/assets/decrypto/end-${won ? "win" : "lose"}.webp`} alt="" decoding="async" />}
        <small>{draw ? "平局" : `${TEAM_NAMES[v.winner!]}获胜`}</small>
        <b>{draw ? "势均力敌" : won ? "情报战胜利！" : "情报被破译了"}</b>
        <p>{v.endReason}</p>
      </div>
      {([t, other(t)] as Team[]).map((k, idx) => (
        <div key={k} style={staggerStyle(idx)} className={"dc-card dc-reveal feel-stagger-item " + TC[k]}>
          <h3><TeamBadge t={k} />{TEAM_NAMES[k]}的关键词{k === t ? "（我队）" : ""}</h3>
          <NotesGrid v={v} team={k} words={v.allWords?.[k] ?? null} />
          {v.tiebreak?.[other(k)] && <p className="dc-note">{TEAM_NAMES[other(k)]}猜：{v.tiebreak[other(k)]!.join("、")}（中 {v.tiebreakHits?.[other(k)] ?? 0} 个）</p>}
        </div>
      ))}
      <div className="dc-dock">
        {host ? <button className="dc-primary" disabled={room.pending} onClick={() => room.act({ type: "REMATCH" })}>再来一局</button> : <p className="dc-auto">等房主开新局</p>}
        <a className="dc-ghost" href="/">回大厅</a>
      </div>
    </section>
  );
}
