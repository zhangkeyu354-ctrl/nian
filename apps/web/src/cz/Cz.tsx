import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import {
  CZ_MIN,
  CZ_MAX,
  CZ_ROUNDS,
  CZ_EMOTES,
  CZ_DEFAULT_TIMING,
  CZ_TIME_CHOICES,
  type CzTiming,
  isCzHan,
  type CzCommand,
  type CzRoundLog,
  type CzSnapshot,
} from "../../../../packages/shared/src/cz-protocol.ts";
import { createCzRoom, savedName, useCzRoom } from "./cz-net.ts";
import { czFeedback, useCzSound } from "./feedback.ts";
import "./cz.css";

type Net = ReturnType<typeof useCzRoom>;
type View = NonNullable<CzSnapshot["view"]>;
const composing = (e: KeyboardEvent) => {
  if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229))
    e.preventDefault();
};
function Rules() {
  return (
    <details className="cz-rules">
      <summary>规则说明</summary>
      <ol>
        <li>3–6 人玩 5 轮。中心字没有人能看见，每人只看见自己的隐藏字。不足 6 人时，多翻开一个所有人都能看见的公开字，它也能和中心字组词，帮大家猜中心字。</li>
        <li>
          选两个不同的提示字，各自与自己的字能组成日常词语，前后都可以。锁定后不能改；所有人选完才同时公布。
        </li>
        <li>
          根据提示猜其他玩家的隐藏字，不用猜谁拿到了那个字。每猜对一个有效的其他玩家字，你和对应玩家各得
          1 分。猜中中心字另得 3 分。
        </li>
        <li>本轮结算时公布所有隐藏字。五轮总分最高者获胜，同分并列。</li>
        <li>
          开局前房主可分别设置提示、猜字的限时，默认提示 90 秒、猜字 120 秒。超时按未提交处理；结算 30
          秒后自动继续。
        </li>
      </ol>
    </details>
  );
}
export function Cz(credentials: { code?: string; token?: string } = {}) {
  const code =
    credentials.code ??
    new URLSearchParams(location.search).get("room")?.toUpperCase();
  return code ? <Room code={code} token={credentials.token} /> : <Entry />;
}
function Entry() {
  const [code, setCode] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const go = (c: string) =>
    location.assign("/?game=cz&room=" + encodeURIComponent(c));
  return (
    <main className="cz-world cz-entry" data-own-click-sound>
      <header className="cz-hero">
        <Landscape />
        <Fan mine="字" hero />
        <p className="cz-kicker">联机派对 · 3–6 人</p>
        <h1>猜字解底</h1>
        <p>写下两个提示，一起猜出藏在中间的字。</p>
      </header>
      <div className="cz-panel cz-ticket">
        <div className="cz-print-title">
          <span>好友开桌</span>
          <span>五轮一局</span>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await createCzRoom();
            if (r.ok) go(r.code);
            else {
              setError(r.error);
              setBusy(false);
            }
          }}
        >
          {busy ? "开桌中…" : "创建新房间"}
        </button>
        <form
          className="cz-form"
          onKeyDown={composing}
          onSubmit={(e) => {
            e.preventDefault();
            const v = code.trim().toUpperCase();
            if (/^[A-Z2-9]{4}$/.test(v)) go(v);
            else setError("请输入四位房号。");
          }}
        >
          <label>
            房号
            <input
              value={code}
              maxLength={4}
              autoCapitalize="characters"
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
          <button>按房号加入</button>
        </form>
        {error && <p role="alert">{error}</p>}
      </div>
      <Rules />
      <a href="/">回大厅</a>
    </main>
  );
}
function Room({ code, token }: { code: string; token?: string }) {
  const net = useCzRoom(code, { token }),
    snap = net.snap;
  const [name, setName] = useState(savedName),
    [action, setAction] = useState<{ scope: string; busy: boolean; err: string }>(),
    [copied, setCopied] = useState(false);
  const stage = snap?.view
    ? `${snap.match}:${snap.view.round}:${snap.view.phase}`
    : snap?.mySeat ? "lobby" : "claim";
  const scope = `${code}:${snap?.mySeat ?? ""}:${stage}`;
  const busy = action?.scope === scope && action.busy;
  const err = action?.scope === scope ? action.err : "";
  const lock = useRef<{ scope: string } | null>(null);
  const [copyError, setCopyError] = useState(false);
  const invite = async () => {
    setCopied(false);
    try {
      if (!navigator.clipboard?.writeText) throw Error();
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
      setCopyError(false);
    } catch {
      setCopyError(true);
      setCopied(false);
    }
  };
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2100);
    return () => clearTimeout(t);
  }, [copied]);
  const inviteButton = useRef<HTMLButtonElement>(null);
  const inviteField = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (copyError) {
      inviteField.current?.focus();
      inviteField.current?.select();
    }
  }, [copyError]);
  const closeManual = () => {
    setCopyError(false);
    inviteButton.current?.focus();
  };
  const surface = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!snap?.view?.phase) return;
    // The Party shell retains its own scroll position. Reset only this game's pane
    // after switching to the shorter final screen; don't move the Party controls.
    const frame = surface.current?.closest(".party-game-frame");
    if (frame) frame.scrollTop = 0;
    else if (surface.current && surface.current.getBoundingClientRect().top < 0)
      surface.current.scrollIntoView({ block: "start", behavior: "instant" });
  }, [snap?.view?.phase, snap?.view?.round]);
  const [soundOn, setSoundOn] = useCzSound();
  const run = async (fn: () => Promise<string | null>) => {
    if (lock.current?.scope === scope || !net.connected) return;
    const intent = { scope };
    lock.current = intent;
    setAction({ scope, busy: true, err: "" });
    let err = "";
    try {
      err = (await fn()) ?? "";
    } finally {
      if (lock.current === intent) {
        lock.current = null;
        setAction({ scope, busy: false, err });
      }
    }
  };
  const host = !!snap?.players.some(
    (p) => p.playerId === snap.mySeat && p.host,
  );
  const party = !!token;
  const canStart =
    !!snap &&
    snap.players.length >= CZ_MIN &&
    snap.players.length <= CZ_MAX &&
    net.connected &&
    !busy;
  const start = () => void run(() => net.lobby({ type: "START" }));
  const setTiming = (timing:CzTiming) => void run(() => net.lobby({ type: "SET_TIMING", timing }));
  return (
    <TokenRoomLifecycle
      socket={net.socket}
      game="cz"
      code={code}
      host={!party && host}
      buttonClass="cz-secondary"
      tokenKey={"cz-seat-" + code}
      actionTarget=".cz-room-tools"
    >
      <main
        className={
          "cz-world" +
          (party ? " cz-party" : "") +
          (snap?.view ? " cz-playing" : " cz-wait")
        }
        data-own-click-sound
        ref={surface}
      >
        <header className="cz-room-header">
          <div className="cz-brand">
            <h1>猜字解底</h1>
            {!party && <span className="cz-code">{code}</span>}
          </div>
          <div className="cz-top-actions">
            <button
              type="button"
              className="cz-secondary cz-icon-button"
              aria-pressed={soundOn}
              aria-label="游戏音效"
              title={soundOn ? "关闭音效" : "开启音效"}
              onClick={() => setSoundOn(!soundOn)}
            >
              <Speaker on={soundOn} />
            </button>
            <div className="cz-room-tools" />
          </div>
        </header>
        {!net.connected && (
          <div className="cz-reconnect">
            <p role="status">连接中，网络恢复后会回到原座位。</p>
            {net.error && net.transportReady && (
              <button className="cz-secondary" type="button" onClick={() => void net.retry()}>
                重试连接
              </button>
            )}
          </div>
        )}
        {(net.error || (!snap?.view && err)) && (
          <p role="alert" className="cz-error">
            {net.error || err}
          </p>
        )}
        {!snap ? (
          <p>正在进入房间…</p>
        ) : !snap.mySeat ? (
          <section className="cz-panel cz-claim" data-testid="cz-lobby">
            {snap.stage === "game" || party ? (
              <p>正在对局，请等待下一场。从大厅开房间的玩家请使用房间里的游戏入口。</p>
            ) : (
              <>
                <div className="cz-print-title">
                  <span>加入字局</span>
                  <span>房号 {code}</span>
                </div>
                <div className="cz-welcome-art">
                  <Landscape />
                  <Fan mine="字" hero />
                </div>
                <h2>给自己取个昵称</h2>
                <form
                  className="cz-form"
                  onKeyDown={composing}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(() => net.claim(name.trim()));
                  }}
                >
                  <label>
                    玩家昵称
                    <input
                      data-testid="cz-name"
                      autoComplete="nickname"
                      maxLength={12}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <button
                    data-testid="cz-claim"
                    disabled={!name.trim() || busy || !net.connected}
                  >
                    {busy ? "正在入座…" : "加入房间"}
                  </button>
                </form>
              </>
            )}
          </section>
        ) : !snap.view ? (
          <section className="cz-panel" data-testid="cz-lobby">
            <div className="cz-print-title">
              <span>3–6 人 · 五轮</span>
              <span>
                {snap.players.length}/{CZ_MAX} 已入座
              </span>
            </div>
            <h2>
              {snap.players.length < CZ_MIN ? "等朋友入座" : "人到齐了，开桌吧"}
            </h2>
            <ul className="cz-lobby-seats">
              {Array.from({ length: CZ_MAX }, (_, i) => {
                const p = snap.players[i];
                return (
                  <li className={p ? "occupied" : "empty"} key={i}>
                    {p ? (
                      <>
                        <Portrait i={i} />
                        <b>{p.name}</b>
                        <small>
                          {p.playerId === snap.mySeat
                            ? "你"
                            : p.host
                              ? "房主"
                              : "已入座"}
                        </small>
                      </>
                    ) : (
                      <>
                        <span className="cz-empty">+</span>
                        <span>空位</span>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
            <TimingPicker timing={snap.timing ?? CZ_DEFAULT_TIMING} host={host}
              disabled={busy || !net.connected} onChange={setTiming} />
            <div className="cz-lobby-actions">
              {!party && (
                <button
                  type="button"
                  className="cz-secondary"
                  ref={inviteButton}
                  onClick={() => void invite()}
                >
                  {copied ? "已复制邀请链接" : "复制邀请链接"}
                </button>
              )}
              {copyError && (
                <div
                  className="cz-manual"
                  onKeyDown={(e) => {
                    if (e.key === "Escape") closeManual();
                  }}
                >
                  <label>
                    长按链接或按 Ctrl/Cmd + C 复制
                    <input
                      readOnly
                      ref={inviteField}
                      aria-label="邀请链接"
                      value={location.href}
                      onFocus={(e) => e.target.select()}
                      onClick={(e) => e.currentTarget.select()}
                    />
                  </label>
                  <button
                    type="button"
                    className="cz-secondary"
                    onClick={closeManual}
                  >
                    关闭
                  </button>
                </div>
              )}
              <p>
                {snap.players.length < CZ_MIN
                  ? `还差 ${CZ_MIN - snap.players.length} 人。`
                  : host
                    ? "现在可以开始。"
                    : "等待房主开局。"}
              </p>
              {host && (
                <button
                  type="button"
                  data-testid="cz-start"
                  disabled={!canStart}
                  onClick={start}
                >
                  {busy ? "开桌中…" : "开始五轮游戏"}
                </button>
              )}
            </div>
          </section>
        ) : (
          <Board
            key={scope}
            snap={snap}
            view={snap.view}
            net={net}
            party={party}
            host={host}
            start={start}
            setTiming={setTiming}
            send={(c) => void run(() => net.send(c))}
            busy={busy}
            error={err}
          />
        )}
        <footer className="cz-footer">
          <Rules />
          {!party && <a href="/">回大厅</a>}
        </footer>
      </main>
    </TokenRoomLifecycle>
  );
}

/** Room settings use the confirmed server snapshot, never a separate client-side timer. */
function TimingPicker({timing,host,disabled,onChange,next=false}: {
  timing:Readonly<CzTiming>;host:boolean;disabled:boolean;onChange:(value:CzTiming)=>void;next?:boolean;
}) {
  return <section className="cz-timing" data-testid="cz-timing" aria-label={next?"下一场限时":"每轮限时"}>
    <header><b>{next?"下一场限时":"每轮限时"}</b><small>{host?"房主可选 · 单位秒":"由房主设置"}</small></header>
    {(["clueSeconds","guessSeconds"] as const).map(key=>{
      const label=key==="clueSeconds"?"提示字":"猜字";
      return <div className="cz-timing-row" role="group" aria-label={label+"时间"} key={key}>
        <span>{label}</span>
        {host ? <div className="cz-timing-options">
          {CZ_TIME_CHOICES.map(seconds=><button type="button" key={seconds}
            data-testid={"cz-time-"+key+"-"+seconds} aria-label={label+" "+seconds+" 秒"}
            aria-pressed={timing[key]===seconds} disabled={disabled}
            onClick={()=>{if(timing[key]!==seconds)onChange({...timing,[key]:seconds});}}>
            {seconds}
          </button>)}
        </div> : <strong data-testid={"cz-time-readonly-"+key}>{timing[key]} 秒</strong>}
      </div>;
    })}
  </section>;
}

// Tiny linocut-style player marks belong to seats, not to the user's nickname.
function Portrait({ i }: { i: number }) {
  const ears = [
    <path d="M7 16 6 5l10 6 8-2 9-5-1 14" key="cat" />,
    <path d="M12 18C0-1 15-6 17 14h5C21-4 37 0 28 18" key="rabbit" />,
    <g key="bear">
      <circle cx="9" cy="11" r="6" />
      <circle cx="31" cy="11" r="6" />
    </g>,
    <path key="fox" d="M10 22 3 6l12 5 10 1 12-8-5 19" />,
    <g key="panda">
      <circle cx="10" cy="11" r="6" fill="#18332f" />
      <circle cx="30" cy="11" r="6" fill="#18332f" />
    </g>,
    <path
      key="dog"
      d="M17 8C10 2 1 9 3 26l10-1 4-12 10 1 3 11 7-3C39 6 33 7 23 8"
      fill="#704939"
    />,
  ];
  return (
    <svg
      viewBox="0 0 40 40"
      fill="#ffedc7"
      aria-hidden="true"
      className={"cz-portrait tone-" + i}
    >
      <circle cx="20" cy="20" r="20" fill="currentColor" />
      <g
        stroke="#16332e"
        strokeWidth="1.3"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {ears[i]}
        <path
          d={
            i === 3
              ? "M6 20Q18-2 34 20L20 35Z"
              : "M6 25C4 6 34 2 34 24C34 37 6 37 6 25Z"
          }
        />
        {i === 0 && <path d="M14 12l2 4m4-6v5m5-4-2 5" strokeWidth="2" />}
        {i === 3 && (
          <path
            d="M6 20Q13 19 20 29Q27 18 34 20Q19-3 6 20"
            fill="#e17547"
            stroke="none"
          />
        )}
        {i === 4 && (
          <g fill="#18332f">
            <circle cx="13" cy="21" r="4" />
            <circle cx="27" cy="21" r="4" />
          </g>
        )}
        {i === 5 && (
          <ellipse cx="12" cy="18" rx="5" ry="6" fill="#935b44" stroke="none" />
        )}
        <g fill={i === 4 ? "#ffedc7" : "#172d26"} stroke="none">
          <circle cx="13" cy="21" r="1.65" />
          <circle cx="27" cy="21" r="1.65" />
        </g>
        <path d="M18 24h4l-2 2z" fill="#18332f" />
        <path d="M16 27q2 2 4-1 2 3 4 1" fill="none" />
      </g>
    </svg>
  );
}

function Landscape() {
  return (
    <svg
      aria-hidden="true"
      className="cz-landscape"
      viewBox="0 0 960 330"
      preserveAspectRatio="xMidYMid slice"
    >
      <path
        fill="#84c5ab"
        opacity=".09"
        d="M-5 200 55 130 85 145 165 75 206 110 244 90 322 155 361 145 459 210 546 120 572 140 658 40 727 95 766 77 845 147 911 82 976 142V330H-5Z"
      />
      <path
        fill="#7dbda7"
        opacity=".12"
        d="M0 246 99 151 134 169 185 138 202 143 251 111 301 161 331 150 389 209 414 186 494 232 582 172 599 185 648 126 696 164 730 132 818 202 866 139 945 166 960 161V330H0Z"
      />
      <g fill="none" stroke="#cfe8bd" opacity=".17" strokeWidth="1.2">
        <path d="M0 245 99 151 134 169 185 138 202 143 251 111 301 161 331 150 389 209M575 177 599 185 648 126 696 164 730 132 818 202 866 139 945 166 960 161" />
        <path d="M252 111 226 155 209 185M657 41l-22 55-24 18m45-73 16 49 28 21M165 75l6 43 20 10" />
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            d={
              "M-20 " +
              (286 + i * 6) +
              "q120 -60 288 -20 T571 260 T880 228 T1100 276"
            }
            transform={"translate(0 " + i * 3 + ")"}
          />
        ))}
      </g>
      <g fill="#ffda8d" opacity=".65">
        {[
          [208, 42],
          [366, 31],
          [527, 45],
          [583, 66],
          [799, 51],
          [617, 217],
          [734, 242],
          [127, 91],
          [299, 214],
          [315, 69],
          [404, 251],
          [558, 284],
        ].map(([x, y], i) => (
          <path
            key={i}
            transform={
              "translate(" +
              x +
              " " +
              y +
              ") scale(" +
              (i % 3 === 0 ? 1 : 0.5) +
              ")"
            }
            d="M0-6Q0 0-5 0Q0 0 0 6Q0 0 5 0Q0 0 0-6Z"
          />
        ))}
      </g>
      <g stroke="#f3e2b2" fill="none" strokeWidth="1.4" opacity=".65">
        <path d="M313 75q10 1 15 8 1-8 10-12M336 91q7-2 13 5 0-7 6-10M600 61q8-2 14 4 3-7 10-7" />
      </g>
    </svg>
  );
}

function Fan({
  mine,
  center,
  open,
  hero = false,
}: {
  mine?: string | null;
  center?: string;
  open?: string | null;
  hero?: boolean;
}) {
  return (
    <div className={"cz-fan" + (hero ? " cz-hero-fan" : "") + (open ? " has-open" : "")}>
      <i className="cz-orbit" aria-hidden="true" />
      <div className="cz-card-stack cz-mine">
        <span>{hero ? "隐藏字" : "我的字"}</span>
        <strong data-testid={hero ? undefined : "cz-my-word"}>{mine}</strong>
        <small>{hero ? "两字作引" : "仅你可见"}</small>
      </div>
      {open && (
        <div className="cz-card-stack cz-open" data-testid="cz-open-word">
          <span>公开字</span>
          <strong>{open}</strong>
          <small>大家可见</small>
        </div>
      )}
      <div
        className={"cz-card-stack cz-center" + (center ? " is-revealed" : "")}
      >
        <span>中心字</span>
        <strong>{center ?? "?"}</strong>
        <small>{center ? "已揭晓" : "猜中 +3"}</small>
      </div>
    </div>
  );
}
function Speaker({ on }: { on: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 9h4l5-5v16l-5-5H3Z" />
      {on ? (
        <path d="M15 8q4 4 0 8m3-11q7 7 0 14" />
      ) : (
        <path d="m16 9 6 6m0-6-6 6" />
      )}
    </svg>
  );
}

function Awards({ log, names }: { log: CzRoundLog[]; names: string[] }) {
  if (!log.length) return null;
  const sum = (pick: (r: CzRoundLog, i: number) => number) =>
    names.map((_, i) => log.reduce((a, r) => a + pick(r, i), 0));
  const list = [
    { title: "最佳出题人", unit: "次被猜中", vals: sum((r, i) => r.given[i] ?? 0) },
    { title: "火眼金睛", unit: "个字猜中", vals: sum((r, i) => r.made[i] ?? 0) },
    { title: "中心神算", unit: "次中心字", vals: sum((r, i) => (r.center[i] ? 1 : 0)) },
  ]
    .map((a) => {
      const top = Math.max(...a.vals);
      return { ...a, top, who: names.filter((_, i) => top > 0 && a.vals[i] === top) };
    })
    // An award everyone shares says nothing; keep it only when it singles someone out.
    .filter((a) => a.top > 0 && a.who.length < names.length);
  if (!list.length) return null;
  return (
    <ul className="cz-honors" aria-label="本场奖项" data-testid="cz-honors">
      {list.map((a) => (
        <li key={a.title}>
          <span className="cz-honor-title">{a.title}</span>
          <b>{a.who.length > 2 ? a.who.length + " 人并列" : a.who.join("、")}</b>
          <small>
            {a.top} {a.unit}
          </small>
        </li>
      ))}
    </ul>
  );
}
const ringNo = (i: number) => String(i + 1).padStart(2, "0");
function Seal({ children, tone = "" }: { children: string; tone?: string }) {
  return <span className={"cz-seal " + tone}>{children}</span>;
}
function HanInput({
  name,
  id,
  v,
  set,
  readOnly,
  issue,
  slot,
  hint,
}: {
  name: string;
  id: string;
  v: string;
  set: (v: string) => void;
  readOnly: boolean;
  issue?: string;
  slot?: string;
  hint?: React.ReactNode;
}) {
  const [composingNow, setComposing] = useState(false);
  const bad = !composingNow && !!issue;
  return (
    <label
      className={
        "cz-entry-tile" +
        (v.trim() && !bad ? " has-ink" : "") +
        (bad ? " bad" : "")
      }
    >
      <span className="cz-input-name">{name}</span>
      {hint}
      <span className="cz-square">
        <input
          data-testid={id}
          value={v}
          readOnly={readOnly}
          autoComplete="off"
          spellCheck={false}
          inputMode="text"
          placeholder={slot ?? ""}
          aria-invalid={bad || undefined}
          aria-describedby={bad ? id + "-issue" : undefined}
          onCompositionStart={() => setComposing(true)}
          onCompositionEnd={(e) => {
            setComposing(false);
            set(e.currentTarget.value);
            hop(e.currentTarget, 1);
          }}
          onChange={(e) => {
            set(e.target.value);
            if (!(e.nativeEvent as InputEvent).isComposing && !composingNow) hop(e.target, 1);
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !e.currentTarget.value && !e.nativeEvent.isComposing) {
              e.preventDefault();
              hop(e.currentTarget, -1);
            }
          }}
        />
      </span>
      {bad && (
        <small id={id + "-issue"} className="cz-issue">
          {issue}
        </small>
      )}
    </label>
  );
}
/** After one Chinese character is written, move to the next empty box in the same form (Backspace on an empty box goes back). */
function hop(el: HTMLInputElement, dir: 1 | -1) {
  if (dir === 1 && !isCzHan(el.value.trim())) return;
  const boxes = Array.from(el.form?.querySelectorAll<HTMLInputElement>("input[data-testid]") ?? []).filter(
    (x) => !x.readOnly && !x.disabled,
  );
  const at = boxes.indexOf(el);
  if (at < 0) return;
  const next =
    dir === 1
      ? boxes.slice(at + 1).find((x) => !x.value.trim())
      : boxes[at - 1];
  if (!next) return;
  // Let the IME finish committing into this box before focus moves.
  window.setTimeout(() => {
    if (document.activeElement === el) next.focus();
  }, 0);
}
const phases = {
  CLUES: "写提示",
  GUESS: "看线索，猜字",
  ROUND_END: "翻牌与计分",
  FINISHED: "终局成绩",
};
function Board({
  snap,
  view,
  net,
  party,
  host,
  start,
  setTiming,
  send,
  busy,
  error,
}: {
  snap: CzSnapshot;
  view: View;
  net: Net;
  party: boolean;
  host: boolean;
  start: () => void;
  setTiming:(value:CzTiming)=>void;
  send: (c: CzCommand) => void;
  busy: boolean;
  error: string;
}) {
  const me = snap.players.findIndex((p) => p.playerId === snap.mySeat);
  const [a, setA] = useState(""),
    [b, setB] = useState(""),
    [letters, setLetters] = useState(snap.players.slice(1).map(() => "")),
    [center, setCenter] = useState("");
  const [time, setTime] = useState(() => net.now());
  const [details, setDetails] = useState(false);
  const [skipAsk, setSkipAsk] = useState(false);
  useEffect(() => {
    if (view.deadline === null) return;
    const t = setInterval(() => setTime(net.now()), 250);
    return () => clearInterval(t);
  }, [view.deadline]);
  const locked = !!view.locked[me],
    pending = busy && !locked,
    editBlocked = busy && net.connected,
    blocked = busy || !net.connected || locked;
  const waiting = view.locked.filter((x) => !x).length;
  const base = { round: view.round, match: snap.match };
  const singleIssue = (value: string) =>
    value &&
    (!isCzHan(value)
      ? "只填一个汉字"
      : value === view.mine
        ? "不能用自己的字"
        : "");
  const x = a.trim(),
    y = b.trim(),
    centerWord = center.trim();
  const aIssue = singleIssue(x),
    bIssue = singleIssue(y) || (x && y === x ? "两个字不能相同" : "");
  const cluesOk = !!x && !!y && !aIssue && !bIssue;
  const guesses = letters.map((x) => x.trim()).filter(Boolean);
  const hasGuess = guesses.length > 0 || !!centerWord;
  const guessIssues = letters.map(
    (value, i) =>
      singleIssue(value.trim()) ||
      (value.trim() &&
      letters.slice(0, i).some((t) => t.trim() === value.trim())
        ? "这个字已填过"
        : ""),
  );
  const centerIssue = singleIssue(centerWord),
    guessOk = !guessIssues.some(Boolean) && !centerIssue;
  const result = view.result,
    max = Math.max(...view.totals);
  const opponents = snap.players.map((_, i) => i).filter((i) => i !== me);
  const secs =
    view.deadline === null
      ? null
      : Math.max(0, Math.ceil((view.deadline - time) / 1000));
  const step = view.phase === "CLUES" ? 0 : view.phase === "GUESS" ? 1 : 2;
  // Last-ten-seconds reminder, only while this seat still has something to lock.
  const cued = useRef("");
  useEffect(() => {
    if (secs === null || locked || (view.phase !== "CLUES" && view.phase !== "GUESS")) return;
    const cue = secs === 10 ? "warn" : secs >= 1 && secs <= 3 ? "tick" : null;
    const key = view.phase + view.round + ":" + secs;
    if (!cue || cued.current === key) return;
    cued.current = key;
    czFeedback(cue);
  }, [secs, locked, view.phase, view.round]);
  const submit = (e: FormEvent, valid: boolean, cmd: CzCommand) => {
    e.preventDefault();
    if (valid && !blocked) send(cmd);
  };
  const receipts = (cmd: "CLUES" | "GUESS") => (
    <div className="cz-receipt" role="status">
      <Seal tone="confirmed">已锁</Seal>
      <div>
        <h3>{cmd === "CLUES" ? "提示字已锁定" : "猜测已锁定"}</h3>
        <p>{waiting > 0 ? `还在等 ${waiting} 位玩家` : "大家都准备好了"}</p>
      </div>
      {cmd === "CLUES" && view.mineClues && (
        <span className="cz-chit-pair">
          {view.mineClues.map((c) => (
            <b key={c}>{c}</b>
          ))}
        </span>
      )}
    </div>
  );
  if (view.phase === "FINISHED") {
    const ranked = snap.players
      .map((p, i) => ({ p, i, total: view.totals[i] }))
      .sort((a, b) => b.total - a.total);
    return (
      <section className="cz-final" data-testid="cz-finished">
        <Landscape />
        <div className="cz-award">
          <Seal>终局</Seal>
          <h2>五轮结算</h2>
          <p>
            {ranked.filter((a) => a.total === max).length > 1
              ? "并列最高分"
              : "本局最高分"}{" "}
            <b>{max}</b>
          </p>
        </div>
        <Awards log={view.log ?? []} names={snap.players.map((p) => p.name)} />
        <ol>
          {ranked.map(({ p, i, total }) => (
            <li key={p.playerId} className={total === max ? "winner" : ""}>
              <span>{ringNo(ranked.findIndex((a) => a.total === total))}</span>
              <Portrait i={i} />
              <b>
                <span>
                  {p.name}
                  {i === me && <small> · 你</small>}
                </span>
                {!!view.log?.length && (
                  <span className="cz-round-gains" aria-label={"每轮得分 " + view.log.map((r) => r.gained[i]).join("、")}>
                    {view.log.map((r, k) => (
                      <i key={k}>+{r.gained[i]}</i>
                    ))}
                  </span>
                )}
              </b>
              <strong>{total} 分</strong>
            </li>
          ))}
        </ol>
        {error && (
          <p role="alert" className="cz-action-error">
            {error}
          </p>
        )}
        {!party && <TimingPicker next timing={snap.timing ?? CZ_DEFAULT_TIMING} host={host}
          disabled={busy || !net.connected} onChange={setTiming} />}
        {party ? (
          <p>在上方房间顶栏查看积分或选择下一局。</p>
        ) : host ? (
          <button
            type="button"
            disabled={busy || !net.connected}
            onClick={start}
          >
            {busy ? "开桌中…" : "原房开始新一场"}
          </button>
        ) : (
          <p>等待房主开始下一场。</p>
        )}
      </section>
    );
  }
  const scoreGuesses = result?.guesses[me];
  const myHit = result?.matches.filter((m) => m.from === me).length ?? 0;
  const myClueHits = result?.matches.filter((m) => m.to === me).length ?? 0;
  const centerHit = !!result?.centerHits.includes(me);
  return (
    <section
      className={"cz-board cz-" + view.phase.toLowerCase()}
      data-testid="cz-game"
    >
      <div className="cz-stage">
        <Landscape />
        <header className="cz-game-head">
          <div className="cz-roundfolio">
            <b>第 {view.round} 轮</b>
            <span aria-label={CZ_ROUNDS + " 轮"}>
              {Array.from({ length: CZ_ROUNDS }, (_, j) => (
                <i className={j < view.round ? "filled" : ""} key={j} />
              ))}
            </span>
          </div>
          <ol className="cz-steps" aria-label="本轮流程">
            {["提示", "猜字", "揭晓"].map((s, i) => (
              <li key={s} aria-current={i === step ? "step" : undefined}>
                {s}
              </li>
            ))}
          </ol>
          {secs !== null && (
            <div
              className={"cz-clock" + (secs <= 10 ? " urgent" : "")}
              aria-label={"剩余 " + secs + " 秒"}
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
              >
                <circle cx="12" cy="13" r="8.5" />
                <path d="M10 1h4m-2 0v3m0 5v4l3 2m3-9 2-2" />
              </svg>
              <b>
                {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}
              </b>
            </div>
          )}
        </header>
        <div className="cz-arena">
          <Fan mine={view.mine} center={result?.center} open={view.open} />
          <ul
            className={"cz-seat-list count-" + snap.players.length}
            aria-label="桌上席位"
          >
            {snap.players.map((p, i) => {
              const mine = i === me;
              const isLocked = view.locked[i];
              const clues = view.clues?.[i];
              const stateText = isLocked
                ? step === 0
                  ? "已锁定"
                  : step === 1
                    ? "已作答"
                    : "已准备"
                : step === 0
                  ? "写提示"
                  : step === 1
                    ? "思考中"
                    : "看结算";
              return (
                <li
                  key={p.playerId}
                  className={
                    "seat-" +
                    i +
                    (mine ? " is-mine" : "") +
                    (isLocked ? " is-locked" : "") +
                    (view.phase === "GUESS" && !locked && !mine ? " can-pick" : "")
                  }
                  onClick={
                    view.phase === "GUESS" && !locked && !mine
                      ? () =>
                          document
                            .querySelector<HTMLInputElement>(
                              `[data-testid="cz-guess-${opponents.indexOf(i) + 1}"]`,
                            )
                            ?.focus()
                      : undefined
                  }
                >
                  <div className="cz-seat-top">
                    <Portrait i={i} />
                    <b title={p.name}>{p.name}</b>
                    {mine && <small>你</small>}
                    <span
                      className="cz-seat-score"
                      aria-label={view.totals[i] + " 分"}
                    >
                      {view.totals[i]}
                    </span>
                  </div>
                  {view.phase === "GUESS" && (
                    <span className="cz-seat-clues">
                      {clues?.map((c, j) => <i key={j}>{c}</i>) ?? (
                        <span>未交提示</span>
                      )}
                    </span>
                  )}
                  {result && (
                    <div className="cz-seat-answer">
                      <b>{result.letters[i]}</b>
                      <span>+{result.gained[i]}</span>
                    </div>
                  )}
                  {result ? (
                    <span
                      className="cz-seat-status cz-seat-pair"
                      data-testid={"cz-reveal-clues-" + i}
                      aria-label={(clues ? "提示 " + clues.join("、") : "未交提示") + "，" + stateText}
                    >
                      <i aria-hidden="true" />
                      {clues ? (
                        <>
                          提示
                          {clues.map((c, j) => (
                            <b key={j}>{c}</b>
                          ))}
                        </>
                      ) : (
                        "未交提示"
                      )}
                    </span>
                  ) : (
                    <span className="cz-seat-status">
                      <i aria-hidden="true" />
                      {stateText}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <section
        className="cz-workbench"
        aria-label={phases[view.phase]}
        aria-busy={pending}
      >
        {view.phase === "CLUES" && (
          <>
            <div className="cz-prompt">
              <h2>写两个提示字</h2>
              <p>各自能和「{view.mine}」组词，前后都可以。</p>
            </div>
            {locked ? (
              receipts("CLUES")
            ) : (
              <form
                onKeyDown={composing}
                onSubmit={(e) =>
                  submit(e, cluesOk, { ...base, type: "CLUES", clues: [x, y] })
                }
              >
                <div className="cz-tile-tray clue-tray">
                  <HanInput
                    name="提示一"
                    id="cz-clue-1"
                    v={a}
                    set={setA}
                    readOnly={editBlocked}
                    issue={aIssue}
                  />
                  <HanInput
                    name="提示二"
                    id="cz-clue-2"
                    v={b}
                    set={setB}
                    readOnly={editBlocked}
                    issue={bIssue}
                  />
                </div>
                {error && (
                  <p role="alert" className="cz-action-error">
                    {error}
                  </p>
                )}
                <div className="cz-action-strip">
                  <span>
                    {!net.connected
                      ? "可继续填写，连接恢复后可提交"
                      : aIssue ||
                        bIssue ||
                        (!cluesOk ? "两格都填好才能锁定" : "锁定后不能更改")}
                  </span>
                  <button
                    type="submit"
                    data-testid="cz-lock-clues"
                    disabled={blocked || !cluesOk}
                  >
                    {pending ? "锁定中…" : "锁定两个提示字"}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
        {view.phase === "GUESS" && (
          <>
            <div className="cz-prompt">
              <h2>猜隐藏字</h2>
              <p>对着每家的提示写，写错位置也照样算分。</p>
            </div>
            {locked ? (
              receipts("GUESS")
            ) : (
              <form
                onKeyDown={composing}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (blocked || !guessOk) return;
                  if (!hasGuess) {
                    setSkipAsk(true);
                    return;
                  }
                  send({
                    ...base,
                    type: "GUESS",
                    guess: { letters: guesses, center: centerWord || null },
                  });
                }}
              >
                <div className="cz-guess-grid">
                  <div className="cz-tile-tray guess-tray">
                    {letters.map((v, i) => {
                      const who = opponents[i];
                      const pair = who === undefined ? null : view.clues?.[who];
                      return (
                      <HanInput
                        key={i}
                        name={who === undefined ? `猜测 ${i + 1}` : snap.players[who].name}
                        hint={
                          who !== undefined && (
                            <span
                              className={"cz-guess-hint" + (pair ? "" : " empty")}
                              aria-label={pair ? "提示 " + pair.join("、") : "未交提示"}
                            >
                              <Portrait i={who} />
                              {pair ? pair.map((c, j) => <i key={j}>{c}</i>) : <em>未交</em>}
                            </span>
                          )
                        }
                        id={`cz-guess-${i + 1}`}
                        v={v}
                        set={(word) => {
                          setSkipAsk(false);
                          setLetters((p) =>
                            p.map((l, j) => (j === i ? word : l)),
                          );
                        }}
                        readOnly={editBlocked}
                        issue={guessIssues[i]}
                      />
                      );
                    })}
                  </div>
                  <div className="cz-guess-center">
                    <HanInput
                      name="猜中心字"
                      id="cz-center-guess"
                      v={center}
                      set={(word) => {
                        setSkipAsk(false);
                        setCenter(word);
                      }}
                      readOnly={editBlocked}
                      issue={centerIssue}
                      slot="?"
                    />
                    <small>中心 +3</small>
                  </div>
                </div>
                {error && (
                  <p role="alert" className="cz-action-error">
                    {error}
                  </p>
                )}
                {skipAsk && !hasGuess ? (
                  <div
                    className="cz-skip-ask"
                    role="group"
                    aria-labelledby="cz-skip-label"
                  >
                    <p id="cz-skip-label" role="status">
                      这一轮不猜任何字？
                    </p>
                    <div className="cz-skip-actions">
                      <button
                        type="button"
                        className="cz-secondary"
                        disabled={blocked}
                        onClick={(e) => {
                          const first =
                            e.currentTarget.form?.querySelector<HTMLInputElement>(
                              'input[data-testid="cz-guess-1"]',
                            );
                          setSkipAsk(false);
                          first?.focus();
                        }}
                      >
                        继续填写
                      </button>
                      <button
                        type="button"
                        className="cz-secondary"
                        data-testid="cz-confirm-skip"
                        disabled={blocked}
                        onClick={() => {
                          if (!blocked)
                            send({
                              ...base,
                              type: "GUESS",
                              guess: { letters: [], center: null },
                            });
                        }}
                      >
                        {pending ? "提交中…" : "确认不猜"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="cz-action-strip">
                    <span>
                      {!net.connected
                        ? "可继续填写，连接恢复后可提交"
                        : guessIssues.find(Boolean) ||
                          centerIssue ||
                          (guesses.length
                            ? `已写 ${guesses.length} 个猜测`
                            : "可以少填或留空")}
                    </span>
                    <button
                      type="submit"
                      className={!hasGuess ? "cz-secondary" : undefined}
                      aria-expanded={!hasGuess ? false : undefined}
                      data-testid="cz-lock-guess"
                      disabled={blocked || !guessOk}
                    >
                      {pending ? "提交中…" : hasGuess ? "锁定猜测" : "本轮不猜"}
                    </button>
                  </div>
                )}
              </form>
            )}
          </>
        )}
        {view.phase === "ROUND_END" && result && (
          <div data-testid="cz-round-end" className="cz-reveal">
            <div className="cz-round-ticket">
              <span className="cz-payout">+{result.gained[me] ?? 0}</span>
              <div>
                <h2>
                  {centerHit
                    ? "猜中了中心字！"
                    : myHit
                      ? "你猜中 " + myHit + " 个字"
                      : myClueHits
                        ? "有人猜中了你的字"
                        : "本轮揭晓"}
                </h2>
                <p>
                  猜中 +{myHit} · 被猜中 +{myClueHits} · 中心 +
                  {centerHit ? 3 : 0}
                </p>
              </div>
            </div>
            {scoreGuesses && (
              <div className="cz-mine-guess" aria-label="我的猜测结果">
                {scoreGuesses.letters.map((letter) => {
                  const hit = result.matches.some(
                    (m) => m.from === me && m.letter === letter,
                  );
                  return (
                    <span
                      className={hit ? "hit" : "miss"}
                      key={letter}
                      aria-label={letter + (hit ? "猜中" : "未中")}
                    >
                      {letter}
                      <i>{hit ? "✓" : "×"}</i>
                    </span>
                  );
                })}
                {scoreGuesses.center && (
                  <span
                    className={centerHit ? "hit" : "miss"}
                    aria-label={
                      "中心 " +
                      scoreGuesses.center +
                      (centerHit ? "猜中" : "未中")
                    }
                  >
                    <small>中心</small>
                    {scoreGuesses.center}
                    <i>{centerHit ? "✓" : "×"}</i>
                  </span>
                )}
              </div>
            )}
            <div className="cz-action-strip">
              <button
                type="button"
                className="cz-text-btn"
                aria-expanded={details}
                onClick={() => setDetails((d) => !d)}
              >
                {details ? "收起计分来由" : "查看每笔分数"}
              </button>
              <button
                type="button"
                data-testid="cz-continue"
                disabled={blocked}
                onClick={() => send({ ...base, type: "CONTINUE" })}
              >
                {locked
                  ? "已准备 · 等 " + waiting + " 位"
                  : pending
                    ? "确认中…"
                    : view.round === CZ_ROUNDS
                      ? "看五轮总成绩"
                      : "继续下一轮"}
              </button>
            </div>
            {error && (
              <p role="alert" className="cz-action-error">
                {error}
              </p>
            )}
            {details &&
              (result.matches.length || result.centerHits.length ? (
                <ul className="cz-score-log">
                  {result.matches.map((m) => (
                    <li key={m.from + ":" + m.to}>
                      {snap.players[m.from]?.name} 猜中{" "}
                      {snap.players[m.to]?.name} 的「{m.letter}」，双方各 +1。
                    </li>
                  ))}
                  {result.centerHits.map((i) => (
                    <li key={"c" + i}>
                      {snap.players[i]?.name} 猜中中心字，+3。
                    </li>
                  ))}
                </ul>
              ) : (
                <p>本轮无人猜中。</p>
              ))}
          </div>
        )}
      </section>
      <div className="cz-social">
        <span>桌边表情</span>
        {CZ_EMOTES.map((emoji) => (
          <button
            key={emoji}
            type="button"
            className="cz-secondary"
            aria-label={`发送表情 ${emoji}`}
            onClick={() => net.emote(emoji)}
          >
            {emoji}
          </button>
        ))}
        <div role="status" className="cz-social-live">
          {net.emotes.at(-1) &&
            `${net.emotes.at(-1)?.name} ${net.emotes.at(-1)?.emoji}`}
        </div>
      </div>
    </section>
  );
}
