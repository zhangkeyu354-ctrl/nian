import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { SeatReclaimDialog } from "../SeatReclaimDialog.tsx";
import { useRoomDissolve } from "../RoomDissolve.tsx";
import {
  RACER_BY_ID,
  racerName,
  total,
  TRACKS,
  PLAYABLE_TRACKS,
  HIDDEN_CHOICE,
  type TrackId,
  type MAView,
} from "../../../../packages/magical-athlete/src/index.ts";
import type { MAAfkAction, MARoomSnapshot } from "../../../../packages/shared/src/ma-protocol.ts";
import { racerArtId } from "../../../../packages/magical-athlete/src/second-wind-preview.ts";
import { createMARoom, savedName, useMARoom } from "./ma-net.ts";
import { ART, PLAYER_COLORS, Track, useVerticalBoard } from "./Track.tsx";
import { installAudioUnlock, musicIsOff, onMusicChange, onMutedChange, setMusicOff, setSfxMuted, sfxMuted, sfxShake, sfxTap, sfxYourTurn, vibrate, wantMusic } from "./sfx.ts";
import { getSpeed, setSpeed, usePlayback, type Show, type Speed } from "./playback.ts";
import { installMotionClock } from "./motion-clock.ts";
import { usePreparedArt } from "./art-cache.ts";
import {FlyingSkill,RollingScore,useWindowFade} from "./LiteMotion.tsx";
import {motionMs} from "./motion-clock.ts";
import { TWIST_CARDS as TWIST_INFO, type TwistCardInfo } from "./twist-cards.ts";
import { RollingNumber, staggerStyle, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import "./ma.css";

const roomFromUrl = () => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? null;
const TWIST_CARDS: Record<number, { title: string; effect: string }> = {
  1: { title: "地上烤鸡！", effect: "当前最后一名选手向前移动 7 格；并列最后的选手都会移动。" },
  2: { title: "镜像世界生效！", effect: "赛道方向反转，选手原地不动，改向另一端冲线。" },
  3: { title: "传送带启动！", effect: "所有在赛选手传送到新起点后一格；本场主移动增加 3 格。" },
  4: { title: "禁跑水潭！", effect: "本场主移动达到 6 格或更多时，该选手直接淘汰。" },
  5: { title: "终点虫潮！", effect: "本场停在终点前最后两格的选手，会后退 5 格。" },
  6: { title: "随机性消失！", effect: "每位玩家各自掷出固定骰点，本场之后使用自己的固定结果。" },
  7: { title: "皮纳塔破了！", effect: "第一弯道后的空格出现 1 分筹码，停上去可拾取。" },
  8: { title: "人人诅咒魔杖！", effect: "本场每回合结束时掷骰，按点数跳过后续行动顺位。" },
  9: { title: "炼金实验室泄露！", effect: "独立的巨口怪物从起点追赶所有选手，包括已变身的咬痕。" },
  10: { title: "观众渴求混乱！", effect: "接下来从剩余牌堆依次再抽两张事件卡，并逐张结算。" },
  11: { title: "交换大会！", effect: "每位玩家私下抽取新选手，决定保留当前选手或交换。" },
  12: { title: "季终决战！", effect: "前两名正常冲线后加赛一场，争夺金牌和银牌。" },
  13: { title: "踩到时之灵！", effect: "触发者立刻淘汰；若还有下一场正常比赛，会额外参赛。" },
};
const goRoom = (code: string) => {
  history.pushState(null, "", `/?game=ma&room=${code}`);
  dispatchEvent(new PopStateEvent("popstate"));
};

export function MagicalAthlete(credentials: { code?: string; token?: string; partyHost?: boolean } = {}) {
  const [room, setRoom] = useState(roomFromUrl);
  useEffect(() => {
    document.title = "魔法运动员 · 桌游合集";
    installAudioUnlock();
    const on = () => setRoom(roomFromUrl());
    addEventListener("popstate", on);
    return () => removeEventListener("popstate", on);
  }, []);
  return <div className="ma-app">{(credentials.code ?? room) ? <Room code={(credentials.code ?? room)!} token={credentials.token} partyHost={credentials.partyHost} /> : <Home />}</div>;
}

function Masthead({ small }: { small?: boolean }) {
  return (
    <header className={"ma-mast" + (small ? " small" : "")}>
      <a className="ma-back" href="/">
        ← 桌游合集
      </a>
      <h1>魔法运动员</h1>
      {!small && (
        <>
          <img className="ma-cover" src={`${ART}/lobby/cover.webp`} alt="" />
          <p>2–8 名玩家各自选秀怪咖选手，比四场赛跑。掷骰、发动能力、把别人绊倒——前两个冲线的拿奖牌。</p>
        </>
      )}
    </header>
  );
}

function Home() {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <main className="ma-home">
      <Masthead />
      <section className="ma-panel">
        <h2>开一场比赛</h2>
        <p className="ma-muted">建好房间后把房间号或二维码发给朋友，每人用自己的手机加入。2–8 人都能玩。</p>
        {error && <p className="ma-error" role="alert">{error}</p>}
        <button
          className="ma-go"
          data-testid="ma-create"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const res = await createMARoom();
            setBusy(false);
            if (!res.ok) return setError(res.error);
            goRoom(res.code);
          }}
        >
          创建房间
        </button>
      </section>
      <section className="ma-panel">
        <h2>加入朋友的房间</h2>
        <form
          className="ma-join"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim().length === 4) goRoom(code.trim().toUpperCase());
          }}
        >
          <input
            aria-label="房间号"
            placeholder="4 位房间号"
            maxLength={4}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <button type="submit">加入</button>
        </form>
      </section>
    </main>
  );
}

function useShareUrl(code: string) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const path = `/?game=ma&room=${code}`;
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
    fetch("/api/info")
      .then((r) => r.json())
      .then((info: { port: number; lan: string[]; publicUrl?: string | null }) =>
        setUrl(
          info.publicUrl
            ? info.publicUrl + path
            : local && info.lan[0]
              ? `http://${info.lan[0]}:${info.port}${path}`
              : location.origin + path,
        ),
      )
      .catch(() => setUrl(location.origin + path));
  }, [code]);
  return url;
}

function Room({ code, token, partyHost }: { code: string; token?: string; partyHost?: boolean }) {
  const net = useMARoom(code, { token });
  useRoomErrorToast(net.error);
  const dissolve = useRoomDissolve(net.socket, "ma", code, "ma-seat-" + code);
  const snap = net.snap;
  const [watching, setWatching] = useState(false);
  if (dissolve.closed) return <main className="ma-home"><Masthead small /><section className="ma-panel"><p role="status">房间已解散</p><a href="/">返回大厅</a></section></main>;
  const withReclaim = (content: React.ReactNode) => <>
    <SeatReclaimDialog socket={net.socket} game="ma" code={code} />
    {content}
    {!token && snap?.mySeat && snap.players.some(player => player.playerId === snap.mySeat && player.host) && <section className="ma-panel">
      <button type="button" disabled={dissolve.busy} onClick={dissolve.dissolve}>解散房间</button>
      {dissolve.error && <p role="alert">{dissolve.error}</p>}
    </section>}
  </>;
  if (!snap)
    return withReclaim(
      <main className="ma-home">
        <Masthead small />
        <section className="ma-panel">
          {net.error ? (
            <>
              <p className="ma-error" role="alert">{net.error}</p>
              <a href="/?game=ma">返回</a>
            </>
          ) : (
            <p>正在连接房间 {code}…</p>
          )}
        </section>
      </main>
    );
  if (snap.kicked)
    return (
      <main className="ma-home ma-kicked-page">
        <Masthead small />
        <section className="ma-panel ma-kicked-card">
          <h2>你已被移出本局</h2>
          <p className="ma-muted">
            {token ? "这局结束后会自动回到派对房，语音不受影响。" : "你的座位已由人机接替，本局无法再操作。"}
          </p>
          {!token && (
            <a className="ma-go" href="/?game=ma">
              回到魔法运动员大厅
            </a>
          )}
        </section>
      </main>
    );
  if (!snap.mySeat && !watching && (snap.stage === "lobby" || snap.players.length > 0))
    return withReclaim(<JoinForm snap={snap} claim={net.claim} reclaimError={net.error} onWatch={snap.stage === "game" ? () => setWatching(true) : undefined} />);
  return withReclaim(snap.stage === "lobby" || !snap.view
    ? <Lobby snap={snap} lobby={net.lobby} />
    : <Game snap={snap} view={snap.view} send={net.send} afk={net.afk} connected={net.connected} partyHost={partyHost} replay={token ? undefined : () => net.lobby({ type: "REOPEN" })} />);
}

function JoinForm({
  snap,
  claim,
  reclaimError,
  onWatch,
}: {
  snap: MARoomSnapshot;
  claim: (n: string) => Promise<string | null>;
  reclaimError: string;
  onWatch?: () => void;
}) {
  const [name, setName] = useState(savedName);
  const [error, setError] = useState("");
  const lobby = snap.stage === "lobby";
  const full = snap.players.length >= 8;
  const join = async (n: string) => {
    setError("");
    const err = await claim(n);
    if (err) setError(err);
  };
  return (
    <main className="ma-home">
      <Masthead small />
      <section className="ma-panel">
        <h2>{lobby ? `加入房间 ${snap.code}` : `房间 ${snap.code} 已经开始了`}</h2>
        {snap.players.length > 0 && (
          <>
            <p className="ma-muted">
              {lobby ? "之前进过这个房间（换了浏览器、退出微信后再进）？点自己的名字接回位置：" : "你是这局的玩家吗？点自己的名字接回位置："}
            </p>
            <div className="ma-rejoin">
              {snap.players.map((p, i) => (
                <button
                  key={p.playerId}
                  type="button"
                  data-testid={"rejoin-" + i}
                  onClick={() => void join(p.name)}
                >
                  <span className="ma-dot" style={{ background: PLAYER_COLORS[i % PLAYER_COLORS.length] }} />
                  我是 {p.name}
                  {!p.connected && <em>离线</em>}
                </button>
              ))}
            </div>
          </>
        )}
        {lobby && (
          <>
            <p className="ma-muted">{snap.players.length > 0 ? "第一次来？输入昵称加入：" : "输入昵称加入："}</p>
            <form
              className="ma-join"
              onSubmit={async (e) => {
                e.preventDefault();
                await join(name);
              }}
            >
              <input data-testid="ma-name" aria-label="昵称" placeholder="你的昵称" maxLength={12} value={name} onChange={(e) => setName(e.target.value)} />
              <button type="submit" className="ma-go" disabled={full || !name.trim()} data-testid="ma-claim">
                {full ? "房间已满" : "加入"}
              </button>
            </form>
          </>
        )}
        {onWatch && (
          <button type="button" onClick={onWatch} data-testid="ma-watch">
            我只是来观战
          </button>
        )}
        {(reclaimError || error) && <p className="ma-error" role="alert">{reclaimError || error}</p>}
      </section>
    </main>
  );
}

function Lobby({ snap, lobby }: { snap: MARoomSnapshot; lobby: (a: Parameters<ReturnType<typeof useMARoom>["lobby"]>[0]) => Promise<string | null> }) {
  const url = useShareUrl(snap.code);
  const [error, setError] = useState("");
  const host = snap.players.find((p) => p.host)?.playerId === snap.mySeat;
  const [points, setPoints] = useState(snap.points);
  const schedule = snap.schedule ?? ["mild", "wild", "mild", "wild"];
  const mapIds: TrackId[] = ["mild", "wild", "twisty-twirl", "whirly-world"];
  const racerPool = !snap.secondWind ? "base" : snap.secondWindOnly ? "second" : "mixed";
  useEffect(() => setPoints(snap.points), [snap.points]);
  const run = async (a: Parameters<typeof lobby>[0]) => setError((await lobby(a)) ?? "");
  return (
    <main className="ma-home">
      <Masthead small />
      <section className="ma-panel ma-invite">
        <div>
          <h2>房间号</h2>
          <div className="ma-code" data-testid="ma-code">
            {snap.code}
          </div>
          <code className="ma-url">{url}</code>
        </div>
        {url && <img src={`/api/qr?text=${encodeURIComponent(url)}`} alt="扫码加入房间" width={150} height={150} />}
      </section>
      <section className="ma-panel">
        <h2>选手们（{snap.players.length}/8）</h2>
        <ul className="ma-players">
          {snap.players.map((p, i) => (
            <li key={p.playerId}>
              <span className="ma-dot" style={{ background: PLAYER_COLORS[i] }} />
              {p.name}
              {p.host && <em>房主</em>}
              {p.bot && <em>人机</em>}
              {p.playerId === snap.mySeat && <em>你</em>}
              {!p.connected && <em className="off">离线</em>}
              {host && p.playerId !== snap.mySeat && (
                <button
                  type="button"
                  className="ma-kick"
                  data-testid={"kick-" + i}
                  aria-label={`移出 ${p.name}`}
                  onClick={() => void run({ type: "KICK", playerId: p.playerId })}
                >
                  移出
                </button>
              )}
            </li>
          ))}
        </ul>
        {host && snap.players.length < 8 && (
          <button type="button" className="ma-add-bot" data-testid="ma-add-bot" onClick={() => void run({ type: "ADD_BOT" })}>
            ＋ 添加人机
          </button>
        )}
        {host && <p className="ma-muted">人数不够时可以加人机一起比赛。</p>}
      </section>
      <section className="ma-panel">
        <h2>每场奖牌分值</h2>
        <p className="ma-muted">
          越后面的比赛越值钱。默认金牌 3 分、银牌 1 分，房主可以修改。
        </p>
        <table className="ma-points">
          <thead>
            <tr>
              <th>场次</th>
              <th>金牌</th>
              <th>银牌</th>
            </tr>
          </thead>
          <tbody>
            {points.map((p, i) => (
              <tr key={i}>
                <td>第 {i + 1} 场</td>
                {(["gold", "silver"] as const).map((k) => (
                  <td key={k}>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      disabled={!host}
                      aria-label={`第 ${i + 1} 场${k === "gold" ? "金牌" : "银牌"}分值`}
                      value={p[k]}
                      onChange={(e) => {
                        const next = points.map((x, j) => (j === i ? { ...x, [k]: Number(e.target.value) } : x));
                        setPoints(next);
                        void run({ type: "SET_POINTS", points: next });
                      }}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="ma-muted"><a href={`${ART}/docs/skillbook.pdf`} target="_blank" rel="noreferrer">原版 36 名选手技能书（PDF）</a></p>
      </section>
      <section className="ma-panel ma-schedule-panel">
        <h2>四场赛程</h2>
        <p className="ma-muted">可以重复选择同一张地图。开局前所有人都能看到本场赛程。</p>
        <div className="ma-schedule-races">
          {schedule.map((selected, i) => (
            <div className="ma-schedule-race" key={i}>
              <strong>第 {i + 1} 场</strong>
              <div className="ma-schedule-maps" role="group" aria-label={`第 ${i + 1} 场地图`}>
                {mapIds.map(id => (
                  <button key={id} type="button" aria-pressed={selected === id}
                    data-testid={`ma-track-${i + 1}-${id}`}
                    disabled={!host || !PLAYABLE_TRACKS.includes(id)}
                    title={PLAYABLE_TRACKS.includes(id) ? TRACKS[id].zh : `${TRACKS[id].zh}尚待验收`}
                    onClick={() => void run({ type: "SET_SCHEDULE", schedule: schedule.map((v, j) => j === i ? id : v) as TrackId[] })}>
                    {TRACKS[id].zh}{!PLAYABLE_TRACKS.includes(id) && <small>待验收</small>}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        {!host && <p className="ma-muted">由房主选择赛程。</p>}
      </section>
      <section className="ma-panel">
        <h2>选手范围</h2>
        <p className="ma-muted">房主选择本局可招募的选手。原版和二代各 36 名；所有人都能看到当前选择。</p>
        <div className="ma-racer-pools" role="radiogroup" aria-label="选手范围">
          {([
            ["base", "仅一代", false, false],
            ["second", "仅二代", true, true],
            ["mixed", "一二代混合", true, false],
          ] as const).map(([id, label, enabled, only]) => (
            <button key={id} type="button" role="radio" aria-checked={racerPool === id}
              data-testid={`ma-racer-pool-${id}`} disabled={!host}
              onClick={() => void run({ type: "SET_SECOND_WIND", enabled, only })}>
              {label}
            </button>
          ))}
        </div>
        {!host && <p className="ma-muted">由房主选择选手范围。</p>}
      </section>
      <section className="ma-panel">
        <h2>怎么拿选手</h2>
        <div className="ma-variant" role="radiogroup" aria-label="怎么拿选手">
          {(
            [
              ["draft", "轮流选秀", "翻开一排选手，大家蛇形轮流挑，每人挑 4 名。"],
              ["random", "🎲 随机模式", "不选秀，系统直接给每人随机发 4 名，全场不会有人拿到同一名选手。"],
            ] as const
          ).map(([k, label, hint]) => (
            <button
              key={k}
              role="radio"
              aria-checked={snap.deal === k}
              data-testid={`ma-deal-${k}`}
              className={snap.deal === k ? "on" : ""}
              disabled={!host}
              onClick={() => run({ type: "SET_DEAL", deal: k })}
            >
              <b>{label}</b>
              <br />
              <small>{hint}</small>
            </button>
          ))}
        </div>
        {!host && <p className="ma-muted">由房主决定。</p>}
        <p className="ma-muted">共 4 场，每场每人派 1 名上场（2 人局也一样）。</p>
      </section>
      {error && (
        <p className="ma-error" role="alert">
          {error}
        </p>
      )}
      {host ? (
        <button className="ma-go" data-testid="ma-start" disabled={snap.players.length < 2} onClick={() => run({ type: "START" })}>
          {snap.players.length < 2 ? "还差 1 人才能开始" : snap.deal === "random" ? "人齐了，随机发选手" : "人齐了，开始选秀"}
        </button>
      ) : (
        <p className="ma-wait">等房主开始…</p>
      )}
    </main>
  );
}

// ---------------------------------------------------------------- 游戏中
type Send = ReturnType<typeof useMARoom>["send"];

function RacerCard({
  id,
  onPick,
  pickLabel,
  dim,
  compact,
}: {
  id: string;
  onPick?: () => void;
  pickLabel?: string;
  dim?: boolean;
  compact?: boolean;
}) {
  const r = RACER_BY_ID.get(id);
  const [zoom, setZoom] = useState(false);
  if (!r) return null;
  return (
    <>
      <article className={"ma-card" + (dim ? " dim" : "") + (compact ? " compact" : "")}>
        <button type="button" className="ma-card-art" onClick={() => setZoom(true)} aria-label={`放大查看 ${r.zh}`}>
          <img src={`${ART}/cards/zh/${id}.webp`} alt={`${r.zh}：${r.powerZh}。${r.text}`} loading="lazy" />
        </button>
        {onPick && (
          <button className="ma-go small" onClick={onPick} data-testid={"pick-" + id}>
            {pickLabel ?? "选它"}
          </button>
        )}
      </article>
      {zoom && <CardLightbox id={id} onClose={() => setZoom(false)} />}
    </>
  );
}

function Game({ snap, view, send, afk, connected, replay, partyHost }: { snap: MARoomSnapshot; view: MAView; send: Send; afk: (a: MAAfkAction) => Promise<string | null>; connected: boolean; replay?: () => Promise<string | null>; partyHost?: boolean }) {
  const [afkTarget, setAfkTarget] = useState<string | null>(null);
  // 进入比赛播放背景音乐，离开就停
  useEffect(() => {
    wantMusic(true);
    return () => wantMusic(false);
  }, []);
  const me = snap.mySeat;
  const gameRoot = useRef<HTMLElement>(null);
  useEffect(() => gameRoot.current ? installMotionClock(gameRoot.current) : undefined, []);
  usePreparedArt(view, me);
  const [error, setError] = useState("");
  const colorOf = useMemo(() => {
    const m = new Map(view.seats.map((id, i) => [id, PLAYER_COLORS[i % PLAYER_COLORS.length]]));
    return (id: string) => m.get(id) ?? "#888";
  }, [view.seats]);
  const name = (id: string) => view.players.find((p) => p.id === id)?.name ?? id;
  // 操作手感：按下就有声音/震动；点了之后按钮转圈、其他按钮暂时点不了，直到服务器回应
  const lastBtn = useRef<HTMLElement | null>(null);
  const [sending, setSending] = useState(false);
  const act = async (c: Parameters<Send>[0]) => {
    const b = lastBtn.current;
    b?.classList.add("sending");
    setSending(true);
    const err = await send(c);
    b?.classList.remove("sending");
    setSending(false);
    setError(err ?? "");
    if (err) vibrate([30, 40, 30]);
  };
  const onPress = (e: React.PointerEvent) => {
    const b = (e.target as Element).closest<HTMLElement>("button, a.ma-go, [role=button]");
    lastBtn.current = b;
    if (b && !(b as HTMLButtonElement).disabled) {
      sfxTap();
      // 按下的位置泛起一圈涟漪
      const r = b.getBoundingClientRect();
      const s = document.createElement("span");
      s.className = "ma-ripple";
      const size = Math.max(r.width, r.height) * 2;
      s.style.width = s.style.height = `${size}px`;
      s.style.left = `${e.clientX - r.left - size / 2}px`;
      s.style.top = `${e.clientY - r.top - size / 2}px`;
      b.appendChild(s);
      setTimeout(() => s.remove(), 600);
    }
  };
  useEffect(() => setError(""), [snap.version]);
  const pb = usePlayback(view);
  // 轮到你：响一声、震一下、底部弹出提醒（动画播完才算）
  const mine = view.players.find((p) => p.id === me);
  const myTurn =
    !!me &&
    !pb.busy &&
    ((view.phase === "draft" && view.draft?.order[view.draft.step] === me) ||
      (view.phase === "choose" && !!mine && !mine.choices.length) ||
      (view.phase === "race" && view.pending?.player === me));
  const [toast, setToast] = useState(false);
  useTurnAlert(myTurn, { sound: false });
  const wasTurn = useRef(false);
  useEffect(() => {
    if (myTurn && !wasTurn.current) {
      sfxYourTurn();
      setToast(true);
      const id = setTimeout(() => setToast(false), 2600);
      wasTurn.current = true;
      return () => clearTimeout(id);
    }
    if (!myTurn) {
      wasTurn.current = false;
      setToast(false);
    }
  }, [myTurn]);
  const [card, setCard] = useState<string | null>(null);
  // 比赛刚结束时，等动画（冲线、颁奖）播完再切到下一场的选人界面
  const showRace = !!view.race && (view.phase === "race" || view.phase === "over" || (view.phase === "choose" && pb.busy));
  const isHost = snap.players.some((p) => p.playerId === me && p.host);
  const canAfk = !!me && view.phase !== "over";
  const vote = snap.vote ?? null;
  const runAfk = async (action: MAAfkAction) => {
    setError("");
    const err = await afk(action);
    if (err) setError(err);
    else setAfkTarget(null);
  };
  const afkPlayer = afkTarget ? snap.players.find((p) => p.playerId === afkTarget && !p.bot) : null;
  const voteNeedFor = (targetId: string) => {
    const others = snap.players.filter((p) => !p.bot && p.playerId !== targetId).length;
    return Math.max(1, Math.floor(others / 2) + 1);
  };
  return (
    <main ref={gameRoot} className={"ma-game phase-" + view.phase + (sending ? " is-sending" : "")} onPointerDownCapture={onPress}>
      {pb.twistShow && <TwistReveal card={pb.twistShow.card} racer={pb.twistShow.racer} onDone={pb.dismissTwist} />}
      {pb.show && !pb.twistShow && <Overlay show={pb.show} view={view} name={name} colorOf={colorOf} me={me} onSkip={pb.skip} />}
      {card && <CardLightbox id={card} onClose={() => setCard(null)} />}
      <div className="ma-topbar">
        <a className="ma-back" href="/">← 合集</a>
        <strong>魔法运动员</strong>
        <span className="ma-muted">房间 {snap.code}{!connected && " · 重新连接中…"}</span>
        <SpeedToggle />
        <MusicToggle />
        <SoundToggle />
      </div>
      {vote && (
        <div className="ma-afk-vote" role="status">
          {vote.target === me ? (
            <>
              <span>大家觉得你可能挂机了…</span>
              <button type="button" className="ma-afk-btn-primary" onClick={() => void runAfk({ type: "VOTE_NO" })}>我还在！</button>
            </>
          ) : (
            <>
              <span>{name(vote.by)} 发起投票：让人机接替 {name(vote.target)}（{vote.yes.length}/{vote.need}）</span>
              <div className="ma-afk-vote-acts">
                {vote.by === me ? (
                  <button type="button" onClick={() => void runAfk({ type: "VOTE_NO" })}>撤回</button>
                ) : vote.yes.includes(me ?? "") ? (
                  <button type="button" onClick={() => void runAfk({ type: "VOTE_NO" })}>改为不同意</button>
                ) : me ? (
                  <button type="button" className="ma-afk-btn-primary" onClick={() => void runAfk({ type: "VOTE_KICK", target: vote.target })}>同意</button>
                ) : null}
              </div>
            </>
          )}
        </div>
      )}
      {toast && !pb.show && (
        <button
          type="button"
          className="ma-turn-toast"
          onClick={() => {
            setToast(false);
            document.querySelector(".ma-cc.you, .ma-decide.you, .ma-banner.you")?.scrollIntoView({ behavior: "smooth", block: "center" });
          }}
        >
          👉 轮到你了！
        </button>
      )}
      <Scores
        view={view}
        me={me}
        colorOf={colorOf}
        compact={showRace}
        roomPlayers={snap.players}
        onTapPlayer={canAfk ? (id) => setAfkTarget(id) : undefined}
      />
      {error && <p className="ma-error" role="alert">{error}</p>}
      {view.phase === "draft" && <Draft view={view} me={me} name={name} act={act} />}
      {view.phase === "choose" && !showRace && <Choose view={view} me={me} act={act} />}
      {showRace && (
        <Race view={view} me={me} name={name} colorOf={colorOf} act={act} pb={pb} openCard={setCard} />
      )}
      {view.phase === "over" && <Final view={view} replay={replay} isHost={partyHost ?? isHost} connected={connected} />}
      <Log view={view} />
      {afkPlayer && (
        <div className="ma-afk-backdrop" onClick={() => setAfkTarget(null)}>
          <div className="ma-afk-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3>{afkPlayer.name} 好像挂机了？</h3>
            <p className="ma-afk-desc">
              {isHost ? "接替后，人机会替他打完这局。" : "发起投票并过半后，人机会替他打完这局。"}
            </p>
            <div className="ma-afk-actions">
              {isHost ? (
                <button type="button" className="ma-afk-btn-danger" onClick={() => void runAfk({ type: "TAKEOVER", target: afkPlayer.playerId })}>
                  让人机接替他
                </button>
              ) : (
                <button type="button" className="ma-afk-btn-danger" onClick={() => void runAfk({ type: "VOTE_KICK", target: afkPlayer.playerId })}>
                  发起投票让人机接替（需要 {voteNeedFor(afkPlayer.playerId)} 票）
                </button>
              )}
              <button type="button" onClick={() => setAfkTarget(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

/** 决定选项按钮：选项是一名选手时（神秘蛋三选一、军师预测等），直接显示它的头像和技能介绍 */
function OptionButton({ o, onPick }: { o: { value: string; label: string }; onPick: () => void }) {
  const r = RACER_BY_ID.get(o.value);
  if (o.value === "roll" && o.label !== "秘密设骰") return <RollButton label={o.label} onRoll={onPick} />;
  if (!r)
    return (
      <button className="" onClick={onPick}>
        {o.label}
      </button>
    );
  return (
    <button className="ma-opt-racer" onClick={onPick} data-racer={r.id}>
      <img src={`${ART}/portraits/${r.id}.webp`} alt="" />
      <span>
        <b>{o.label}</b>
        <em>【{r.powerZh}】</em>
        <small>{r.text}</small>
      </span>
    </button>
  );
}

/** 掷骰按钮：按住时骰子在手里晃（声音 + 震动），松手就掷；轻点也能直接掷 */
function RollButton({ label, onRoll }: { label: string; onRoll: () => void }) {
  const [hold, setHold] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
    setHold(false);
  };
  useEffect(() => stop, []);
  return (
    <button
      className={"ma-go ma-roll" + (hold ? " holding" : "")}
      onPointerDown={() => {
        setHold(true);
        sfxShake();
        timer.current = setInterval(sfxShake, 110);
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={onRoll}
    >
      <span className="ma-roll-die" aria-hidden="true">🎲</span>
      {label.replace("🎲", "").trim() || "掷骰"}
      <small>{hold ? "松手掷出！" : "按住摇一摇"}</small>
    </button>
  );
}

/** 动画速度：慢 / 正常 / 快，点一下换一档，只影响自己的手机 */
function SpeedToggle() {
  const [s, setS] = useState<Speed>(getSpeed);
  const next: Record<Speed, Speed> = { slow: "normal", normal: "fast", fast: "slow" };
  const label: Record<Speed, string> = { slow: "🐢 慢", normal: "🚶 正常", fast: "🐇 快" };
  return (
    <button
      type="button"
      className="ma-sound ma-speed"
      data-testid="ma-speed"
      aria-label={`动画速度：${label[s]}，点一下切换`}
      onClick={() => {
        const n = next[s];
        setSpeed(n);
        setS(n);
      }}
    >
      {label[s]}
    </button>
  );
}

/** 背景音乐开关：只管音乐，音效照常；存本机 */
function MusicToggle() {
  const [off, setOff] = useState(musicIsOff);
  const [m, setM] = useState(sfxMuted);
  useEffect(() => onMusicChange(setOff), []);
  useEffect(() => onMutedChange(setM), []);
  return (
    <button type="button" className={"ma-sound ma-music" + (off || m ? " off" : "")} onClick={() => setMusicOff(!off)} aria-label={off ? "打开音乐" : "关闭音乐"} title={off ? "打开音乐" : "关闭音乐"} data-testid="ma-music">
      🎵
    </button>
  );
}

function SoundToggle() {
  const [m, setM] = useState(sfxMuted);
  useEffect(() => onMutedChange(setM), []);
  return (
    <button type="button" className="ma-sound" onClick={() => setSfxMuted(!m)} aria-label={m ? "打开声音" : "关闭声音"} data-testid="ma-sound">
      {m ? "🔇" : "🔊"}
    </button>
  );
}

function Scores({
  view,
  me,
  colorOf,
  compact,
  roomPlayers,
  onTapPlayer,
}: {
  view: MAView;
  me: string | null;
  colorOf: (id: string) => string;
  compact?: boolean;
  roomPlayers?: MARoomSnapshot["players"];
  onTapPlayer?: (id: string) => void;
}) {
  // 得分变化时：分数跳一下，旁边弹出「+N」
  const prev = useRef<Map<string, number> | null>(null);
  const [bump, setBump] = useState<Map<string, { id: number; d: number }>>(new Map());
  const totals = view.players.map((p) => [p.id, total(p.chips)] as const);
  const key = totals.map(([, v]) => v).join(",");
  useEffect(() => {
    const now = new Map(totals);
    if (prev.current) {
      const next = new Map<string, { id: number; d: number }>();
      for (const [id, v] of now) {
        const d = v - (prev.current.get(id) ?? v);
        if (d) next.set(id, { id: Date.now() + Math.random(), d });
      }
      if (next.size) {
        setBump(next);
        setTimeout(() => setBump(new Map()), 1600);
      }
    }
    prev.current = now;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return (
    <ul className={"ma-scores" + (compact ? " compact" : "")}>
      {view.players.map((p) => {
        const runners = view.race && !view.race.over ? view.race.tokens.filter((t) => t.owner === p.id) : [];
        const rp = roomPlayers?.find((x) => x.playerId === p.id);
        const isTakenOver = !!rp?.bot && !rp.name.startsWith("人机");
        const isOffline = !!rp && !rp.bot && !rp.connected;
        const tappable = !!onTapPlayer && p.id !== me && !!rp && !rp.bot;
        return (
          <li
            key={p.id}
            data-seat={p.id}
            className={(p.id === me ? "me" : "") + (tappable ? " tappable" : "")}
            style={{ borderColor: colorOf(p.id) }}
            onClick={tappable ? () => onTapPlayer(p.id) : undefined}
          >
            <span className="ma-dot" style={{ background: colorOf(p.id) }} />
            <span className="ma-pname">{p.name}</span>
            {isTakenOver && <span className="ma-tag-bot">托管</span>}
            {isOffline && <span className="ma-tag-off">离线</span>}
            <b className={"ma-total" + (bump.has(p.id) ? " bump" : "")}>
              <RollingScore value={total(p.chips)}/>
            </b>
            {bump.has(p.id) && (
              <em className="ma-score-pop">
                {bump.get(p.id)!.d > 0 ? "+" : ""}
                {bump.get(p.id)!.d}
              </em>
            )}
            <small>
              {runners.length ? runners.map((r) => racerName(r.racer)).join("、") : view.phase === "choose" ? (p.choices.length ? "已选好" : "选择中") : `${p.hand.length} 名选手`}
            </small>
          </li>
        );
      })}
    </ul>
  );
}

function Draft({ view, me, name, act }: { view: MAView; me: string | null; name: (id: string) => string; act: (c: Parameters<Send>[0]) => void }) {
  const d = view.draft!;
  const turn = d.order[d.step];
  const mine = view.players.find((p) => p.id === me);
  return (
    <section className="ma-stage">
      <h2>第 {d.round + 1} 轮选秀（蛇形）</h2>
      <p className={"ma-banner" + (turn === me ? " you" : "")}>
        {turn === me ? "轮到你了：从下面挑一名选手" : `等待 ${name(turn)} 挑选…`}
      </p>
      <ol className="ma-order">
        {d.order.map((id, i) => (
          <li key={i} className={i < d.step ? "done" : i === d.step ? "now" : ""}>{name(id)}</li>
        ))}
      </ol>
      <div className="ma-cards">
        {d.pool.map((id) => (
          <RacerCard key={id} id={id} onPick={turn === me ? () => act({ type: "DRAFT", racer: id }) : undefined} />
        ))}
      </div>
      {mine && mine.hand.length > 0 && (
        <>
          <h3>你的队伍</h3>
          <div className="ma-cards">{mine.hand.map((id) => <RacerCard key={id} id={id} compact />)}</div>
        </>
      )}
    </section>
  );
}

function TwistCardFace({ c }: { c: TwistCardInfo }) {
  return (
    <div className="ma-twist-card">
      <small>TWIST 事件卡 · 编号 {String(c.id).padStart(2, "0")}</small>
      <b>{c.zh}</b>
      <i>{c.en}</i>
      <p>{c.text}</p>
      {c.lasting && <em>持续到本场结束</em>}
    </div>
  );
}

/** 翻开事件卡：留在自己屏幕上，点「知道了」才消失（不影响别人） */
export function TwistReveal({ card, racer, onDone }: { card: number; racer: string; onDone: () => void }) {
  const c = TWIST_INFO[card] ?? { id: card, zh: `事件 ${card}`, en: "", text: "详见比赛记录。" };
  return (
    <div className="ma-twist-reveal" role="dialog" aria-modal="true" aria-label={`事件卡：${c.zh}`} data-testid="ma-twist-reveal">
      <div className="ma-twist-pop">
        <p className="ma-twist-title">{racerName(racer)} 冲过 TWIST，翻开事件卡！</p>
        <TwistCardFace c={c} />
        <button type="button" className="ma-twist-ok" data-testid="ma-twist-ok" onClick={onDone} autoFocus>
          知道了
        </button>
      </div>
    </div>
  );
}

/** 本场已翻开的事件卡：随时点开再看 */
function TwistDeck({ drawn }: { drawn: number[] }) {
  const [open, setOpen] = useState(false);
  const close = (event: React.MouseEvent) => {
    event.stopPropagation();
    setOpen(false);
  };
  return (
    <>
      <button type="button" className={"ma-twist-deck" + (drawn.length ? " has" : "")} data-testid="ma-twist-deck" onClick={() => setOpen(true)}>
        🃏 事件卡{drawn.length ? ` ${drawn.length}` : ""}
      </button>
      {open && createPortal(
        <div className="ma-app ma-lightbox-root"><div className="ma-twist-reveal" role="dialog" aria-modal="true" aria-label="本场事件卡" data-testid="ma-twist-list" onClick={close}>
          <div className="ma-twist-pop list" onClick={(e) => e.stopPropagation()}>
            <p className="ma-twist-title">本场事件卡</p>
            {drawn.length ? (
              drawn.map((id, i) => TWIST_INFO[id] && (
                <div key={id}>
                  <small className="ma-twist-order">第 {i + 1} 张</small>
                  <TwistCardFace c={TWIST_INFO[id]} />
                </div>
              ))
            ) : (
              <p className="ma-twist-empty">还没翻开。第一次有人冲过 TWIST 格时会翻开一张事件卡（每场最多一次，「观众渴求混乱」会再连抽两张）。</p>
            )}
            <button type="button" className="ma-twist-ok" onClick={close}>关闭</button>
          </div>
        </div></div>, document.body,
      )}
    </>
  );
}

function Choose({ view, me, act }: { view: MAView; me: string | null; act: (c: Parameters<Send>[0]) => void }) {
  const mine = view.players.find((p) => p.id === me);
  const idx = view.race ? view.race.index + 1 : 0;
  const track = TRACKS[view.settings.schedule[idx] ?? "mild"];
  const pts = view.settings.points[idx];
  const need = view.settings.variant === "double" ? 2 : 1;
  const [sel, setSel] = useState<string[]>([]);
  useEffect(() => setSel([]), [idx]);
  const sent = mine?.choices.filter((c) => c !== HIDDEN_CHOICE) ?? [];
  return (
    <section className="ma-stage">
      <h2>第 {idx + 1} 场 · {track.zh}</h2>
      <p className="ma-muted">
        本场冠军 {pts.gold} 分、亚军 {pts.silver} 分。大家秘密选好后同时公开，每名选手只能上场一次。
        {need === 2 && " 双选手规则：这一场派 2 名不同的选手。"}
      </p>
      {mine ? (
        sent.length ? (
          <p className="ma-banner">你派出了 {sent.map(racerName).join("、")}，等其他人选好…</p>
        ) : (
          <p className="ma-banner you">{need === 2 ? `选出本场的 2 名选手（已选 ${sel.length}/2）` : "选出本场的选手"}</p>
        )
      ) : (
        <p className="ma-banner">观战中</p>
      )}
      {need === 2 && mine && !sent.length && sel.length === 2 && (
        <button className="ma-go" data-testid="ma-choose-confirm" onClick={() => act({ type: "CHOOSE", racers: sel })}>
          派 {sel.map(racerName).join("、")} 上场
        </button>
      )}
      {mine && (
        <div className="ma-cards">
          {mine.hand.map((id) => {
            const used = mine.used.includes(id);
            const picked = need === 2 ? sel.includes(id) : sent.includes(id);
            return (
              <RacerCard
                key={id}
                id={id}
                dim={used}
                onPick={
                  used
                    ? undefined
                    : need === 1
                      ? () => act({ type: "CHOOSE", racer: id })
                      : () => setSel((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id].slice(-2)))
                }
                pickLabel={picked ? (need === 2 ? "已选（再点取消）" : "已选（可改）") : "派它上场"}
              />
            );
          })}
        </div>
      )}
    </section>
  );
}

function Race({
  view,
  me,
  name,
  colorOf,
  act,
  pb,
  openCard,
}: {
  view: MAView;
  me: string | null;
  name: (id: string) => string;
  colorOf: (id: string) => string;
  act: (c: Parameters<Send>[0]) => void;
  pb: ReturnType<typeof usePlayback>;
  openCard: (id: string) => void;
}) {
  const race = view.race!;
  const p = view.pending;
  const track = TRACKS[race.track];
  const mine = race.tokens.filter((t) => t.owner === me);
  const shownOf = (racer: string) => pb.shown?.get(racer);
  const [fit, setFit] = useState(true);
  // 手机竖屏：默认「清晰棋盘」（格子大、一屏放得下），可切到原版棋盘（放大、可上下滑）
  const portrait = useVerticalBoard();
  const [layout, setLayout] = useState<"grid" | "art">(() => {
    try {
      return localStorage.getItem("ma-board-layout") === "art" ? "art" : "grid";
    } catch {
      return "grid";
    }
  });
  const flipLayout = () =>
    setLayout((l) => {
      const n = l === "grid" ? "art" : "grid";
      try {
        localStorage.setItem("ma-board-layout", n);
      } catch {
        /* 忽略 */
      }
      return n;
    });
  const useGrid = portrait && layout === "grid";
  // 棋盘占满屏宽后，操作区可能在屏幕下面：轮到你且看不到操作区时，底部浮出一条操作栏
  const decideRef = useRef<HTMLDivElement>(null);
  const [decideSeen, setDecideSeen] = useState(true);
  useEffect(() => {
    const el = decideRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setDecideSeen(e.isIntersecting), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  });
  // 竖版原版棋盘：操作放在赛道中间空白处，下面的操作区隐藏，棋盘更大
  const centerMode = portrait && !useGrid;
  // 底部浮动操作栏只给手机竖屏用（电脑屏幕够大，操作区本来就看得到）
  const showBar = portrait && !centerMode && !!p && !race.over && p.player === me && !pb.busy && !decideSeen;
  // 普通掷骰（只有「掷骰」一个选项）：不需要说明文字，只留「谁在动」和骰子按钮
  const rollOnly = !!p && p.options.length === 1 && p.options[0].value === "roll" && p.options[0].label !== "秘密设骰";
  const centerCard =
    centerMode && p && !race.over ? (
      <div className={"ma-cc" + (p.player === me ? " you" : "") + (pb.busy ? " waiting" : "") + (rollOnly ? " roll-only" : "")}>
        <p className="ma-who">
          <span className="ma-dot" style={{ background: colorOf(p.player) }} />
          {p.player === me ? "你" : name(p.player)}
          {p.racer && ` · ${racerName(p.racer)}`}
        </p>
        {!rollOnly && <p className="ma-cc-prompt">{p.prompt}</p>}
        {pb.busy ? (
          <p className="ma-muted">动画播放中…</p>
        ) : p.player === me ? (
          <div className="ma-options">
            {p.options.map((o) => (
              <OptionButton key={o.value} o={o} onPick={() => act({ type: "ANSWER", value: o.value })} />
            ))}
          </div>
        ) : (
          <p className="ma-muted">等待对方操作…</p>
        )}
      </div>
    ) : null;
  return (
    <section className="ma-race">
      {mine.length > 0 && (
        <Fold
          id="mine"
          className="ma-mine-fold"
          defaultOpen={!isPhone()}
          title={
            <span className="ma-mine-title">
              {mine.map((t) => (
                <img key={t.racer} src={`${ART}/portraits/${racerArtId(t)}.webp`} alt="" />
              ))}
              我的选手：{mine.map((t) => `${racerName(t.racer)}【${RACER_BY_ID.get(t.base)?.powerZh}】`).join("、")}
            </span>
          }
        >
          <div className="ma-mine" data-testid="ma-mine">
            {mine.map((t) => {
              const r = RACER_BY_ID.get(t.racer)!;
              const power = RACER_BY_ID.get(t.base);
              return (
                <button key={t.racer} type="button" className="ma-mine-card" onClick={() => openCard(t.racer)}>
                  <img src={`${ART}/portraits/${racerArtId(t)}.webp`} alt="" />
                  <span>
                    <small>点开看卡</small>
                    <b>{r.zh}</b>
                    <em>
                      【{power?.powerZh}】{power?.text}
                      {t.base !== t.racer && `（来自${racerName(t.base)}）`}
                      {race.hogs?.some((h) => h.rider === t.racer) && " · 🐗 持有野猪坐骑"}
                    </em>
                  </span>
                </button>
              );
            })}
          </div>
        </Fold>
      )}
      <div className={"ma-board" + (useGrid ? " grid-mode" : "") + (pb.shake ? " shake" : "")}>
        <div className="ma-board-head">
          <b>第 {race.index + 1} 场 · {track.zh}{race.finale ? " · 附加决赛" : ""}</b>
          {race.track === "twisty-twirl" && race.twist && <TwistDeck drawn={race.twist.drawn.filter((c) => !pb.twistHidden.includes(c))} />}
          {race.twist?.reversed && (
            <span className="ma-direction-reversed" role="status">↶ 镜像世界：向旧起点前进 · 第 0 格冲线</span>
          )}
          {portrait ? (
            <button type="button" className="ma-zoom" onClick={flipLayout} data-testid="ma-zoom">
              {useGrid ? "🖼 原版棋盘" : "🔲 清晰棋盘"}
            </button>
          ) : (
            <button type="button" className="ma-zoom" onClick={() => setFit((f) => !f)} data-testid="ma-zoom">
              {fit ? "🔍 放大赛道" : "🗺 看整条赛道"}
            </button>
          )}
          {race.track === "wild" ? (
            <span className="ma-legend">
              <i className="star">★</i>星星 +1 分 <i className="rock">▲</i>石头摔倒 <i className="arrow">➜</i>箭头额外前进/后退
            </span>
          ) : race.track === "mild" ? (
            <span className="ma-legend">普通赛道，没有特殊格</span>
          ) : race.track === "twisty-twirl" ? (
            <span className="ma-legend" data-testid="ma-twist-legend">✦ 首次跨过第 13→14 格会抽事件卡，点「🃏 事件卡」随时查看</span>
          ) : race.track === "whirly-world" ? (
            <span className="ma-legend">↔ 停在彩色管道口会传送，经过不触发</span>
          ) : null}
        </div>
        <Track
          race={race}
          colorOf={colorOf}
          me={me}
          shown={pb.shown}
          monsterView={pb.monsterShown}
          moving={pb.moving}
          travel={pb.travel}
          onPawn={openCard}
          fit={portrait ? false : fit}
          layout={useGrid ? "grid" : "art"}
          center={centerCard}
          floats={pb.floats}
          link={pb.link}
          spot={pb.spot}
          hit={pb.hit}
          target={pb.target}
          raceFx={pb.raceFx}
        />
      </div>
      {showBar && p && (
        <div className="ma-actbar" role="region" aria-label="轮到你操作">
          <p>{rollOnly ? `你 · ${p.racer ? racerName(p.racer) : ""}` : `${p.racer && !p.prompt.includes(racerName(p.racer)) ? `${racerName(p.racer)}：` : ""}${p.prompt}`}</p>
          <div className="ma-options">
            {p.options.map((o) => (
              <OptionButton key={o.value} o={o} onPick={() => act({ type: "ANSWER", value: o.value })} />
            ))}
          </div>
        </div>
      )}
      <div className={"ma-side" + (centerMode ? " center-mode" : "")}>
        {p && !race.over && (
          <div ref={decideRef} className={"ma-decide" + (p.player === me ? " you" : "") + (pb.busy ? " waiting" : "")} data-testid="ma-decide">
            <p className="ma-who">
              <span className="ma-dot" style={{ background: colorOf(p.player) }} />
              {p.player === me ? "你" : name(p.player)}
              {p.racer && ` · ${racerName(p.racer)}`}
            </p>
            <p className="ma-prompt">{p.prompt}</p>
            {pb.busy ? (
              <p className="ma-muted">动画播放中…</p>
            ) : p.player === me ? (
              <div className="ma-options">
                {p.options.map((o) => (
                  <OptionButton key={o.value} o={o} onPick={() => act({ type: "ANSWER", value: o.value })} />
                ))}
              </div>
            ) : (
              <p className="ma-muted">等待对方操作…</p>
            )}
          </div>
        )}
        <Fold id="runners" title="场上选手（点选手看卡）" defaultOpen={!isPhone()}>
        <ul className="ma-runners">
          {race.tokens.map((t0) => {
            const t = { ...t0, ...(shownOf(t0.racer) ?? {}) };
            const r = RACER_BY_ID.get(t.racer)!;
            const copied = t.base !== t.racer ? `（能力：${racerName(t.base)}）` : "";
            return (
              <li
                key={t.racer}
                className={(t.out ? "out" : "") + (t.owner === me ? " me" : "")}
                style={{ borderLeftColor: colorOf(t.owner) }}
                onClick={() => openCard(t.racer)}
              >
                <img className="ma-portrait" src={`${ART}/portraits/${racerArtId(t)}.webp`} alt="" />
                <div>
                  <b>{r.zh}</b> <small>{name(t.owner)}</small>
                  <small className="ma-state">
                    {t.place ? `🏁 第 ${t.place} 名` : t.out ? "已淘汰" : `第 ${t.pos} 格${t.tripped ? " · 摔倒" : ""}`}
                  </small>
                  <p>{RACER_BY_ID.get(t.base)?.powerZh ?? r.powerZh}：{RACER_BY_ID.get(t.base)?.text ?? r.text}{copied}</p>
                </div>
              </li>
            );
          })}
        </ul>
        </Fold>
      </div>
    </section>
  );
}

/** 可以收起 / 展开的区块（手机上省地方，把屏幕留给赛道） */
function Fold({
  id,
  title,
  defaultOpen,
  children,
  className = "",
}: {
  id: string;
  title: React.ReactNode;
  defaultOpen: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const key = "ma-fold-" + id;
  const [open, setOpen] = useState(() => {
    try {
      const v = localStorage.getItem(key);
      return v === null ? defaultOpen : v === "1";
    } catch {
      return defaultOpen;
    }
  });
  const toggle = () => {
    setOpen((o) => {
      try {
        localStorage.setItem(key, o ? "0" : "1");
      } catch {
        /* 忽略 */
      }
      return !o;
    });
  };
  return (
    <section className={"ma-fold " + className + (open ? " open" : "")}>
      <button type="button" className="ma-fold-head" onClick={toggle} aria-expanded={open} data-testid={"fold-" + id}>
        <span>{title}</span>
        <i>{open ? "收起 ▲" : "展开 ▼"}</i>
      </button>
      {open && <div className="ma-fold-body">{children}</div>}
    </section>
  );
}

const isPhone = () => typeof matchMedia === "function" && matchMedia("(max-width: 760px)").matches;

function CardLightbox({ id, onClose }: { id: string; onClose: () => void }) {
  const r = RACER_BY_ID.get(id);
  if (!r) return null;
  const close = (event: React.MouseEvent) => {
    event.stopPropagation();
    onClose();
  };
  return createPortal(
    <div className="ma-app ma-lightbox-root">
      <div className="ma-lightbox" role="dialog" aria-modal="true" aria-label={r.zh} onClick={close}>
        <img src={`${ART}/cards/zh/${id}.webp`} alt="" />
        <div className="ma-lightbox-text">
          <h3>{r.zh}</h3>
          <p><b>{r.powerZh}</b> {r.text}</p>
          {r.notes && <p className="ma-notes">{r.notes}</p>}
          <button type="button" onClick={close}>关闭</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** 屏幕中央的大骰子 / 技能发动 / 冲线 / 开场提示：所有人同时看到 */
export function Overlay({
  show,
  view,
  name,
  colorOf,
  me,
  onSkip,
}: {
  show: Show;
  view: MAView;
  name: (id: string) => string;
  colorOf: (id: string) => string;
  me: string | null;
  onSkip: () => void;
}) {
  const owner = (racer: string) => view.race?.tokens.find((t) => t.racer === racer)?.owner ?? "";
  const artId = (racer: string) => racerArtId(view.race?.tokens.find((t) => t.racer === racer) ?? { racer });
  const seatNo = (pid: string) => (view.seats.indexOf(pid) % PLAYER_COLORS.length) + 1;
  const overlayRef=useRef<HTMLDivElement>(null);
  useWindowFade(overlayRef,["finish","podium","stats","champion"].includes(show.kind)?show.duration??0:0);
  const dieSeat = (pid: string) => (Math.max(0, view.seats.indexOf(pid)) % 8) + 1;
  let body:React.ReactNode;
  if (show.kind === "roll") {
    body = (
      <div className="ma-ov-roll">
        <p>
          <span className="ma-dot" style={{ background: colorOf(show.player) }} />
          {show.player === me ? "你" : name(show.player)} 为 {racerName(show.racer)}{show.reroll ? " 重掷" : " 掷骰"}
        </p>
        <RollingDie seat={dieSeat(show.player)} value={show.value} rolling={show.rolling} />
        {!show.rolling && <p className="ma-ov-big">掷出 {show.value}</p>}
      </div>
    );
  } else if (show.kind === "monster_roll") {
    body = <div className="ma-ov-roll ma-ov-monster-roll" data-testid="ma-monster-roll">
      <p>🐺 巨口怪物掷骰</p>
      <RollingDie seat={1} value={show.value} rolling={show.rolling} />
      {!show.rolling && <p className="ma-ov-big">掷出 {show.value} · 怪物开始追赶！</p>}
    </div>;
  } else if (show.kind === "duel") {
    body = (
      <div className="ma-ov-roll">
        <p>⚔️ 决斗！</p>
        <div className="ma-duel">
          {[show.a, show.b].map((d, i) => (
            <div key={i}>
              <RollingDie seat={dieSeat(owner(d.racer))} value={d.value} rolling={show.rolling} />
              <small>{racerName(d.racer)}</small>
            </div>
          ))}
        </div>
        {!show.rolling && (
          <p className="ma-ov-big">
            {show.a.value} : {show.b.value}
          </p>
        )}
      </div>
    );
  } else if (show.kind === "power") {
    const r = RACER_BY_ID.get(show.power);
    const pid = owner(show.racer);
    const mine = pid === me;
    body = (
      <FlyingSkill racer={show.racer} duration={show.duration??motionMs(2600)}><div className={"ma-ov-skill" + (mine ? " mine" : "")} style={{ ["--pc" as string]: colorOf(pid) }}>
        <p className="ma-skill-who">{mine ? "✨ 你的技能触发了！" : `✨ ${name(pid)} 的技能触发了！`}</p>
        <img src={`${ART}/portraits/${artId(show.racer)}.webp`} alt="" />
        <b className="ma-skill-name">
          {racerName(show.racer)}【{r?.powerZh ?? show.power}】
        </b>
        <p className="ma-skill-text">{show.text.replace(/^[^】]*】：?/, "")}</p>
      </div></FlyingSkill>
    );
  } else if (show.kind === "twist_card") {
    const card = TWIST_CARDS[show.card];
    body = <div className="ma-ov-twist" data-testid="ma-twist-card-overlay">
      <small>扭扭赛道 · 事件卡 {String(show.card).padStart(2, "0")}</small>
      <div className="ma-ov-twist-face"><span aria-hidden="true">✦</span><b>{card?.title ?? "事件发生！"}</b></div>
      <p>{card?.effect ?? "请查看比赛记录。"}</p>
      <em>{racerName(show.racer)} 首次跨过 TWIST，抽出了这张卡</em>
    </div>;
  } else if (show.kind === "curse_wand") {
    body = <div className="ma-ov-curse" data-testid="ma-curse-wand-overlay">
      <small>扭扭赛道 · 事件播报</small>
      <h2>🪄 人人诅咒魔杖</h2>
      <p>{show.player === me ? "你" : name(show.player)} 的回合结束</p>
      <RollingDie seat={dieSeat(show.player)} value={show.value} rolling={show.rolling} />
      {!show.rolling && <>
        <strong className="ma-ov-curse-result">掷出 {show.value} · 跳过 {show.skipped.length} 个行动顺位</strong>
        <ol aria-label="被跳过的行动顺位">
          {show.skipped.map((t, i) => <li key={`${i}-${t.racer}`}>
            <span className="ma-dot" style={{ background: colorOf(t.owner) }} />
            <span>{name(t.owner)} · {racerName(t.racer)}</span>
            {t.status && <small>{t.status === "out" ? "已淘汰" : "已冲线"}</small>}
          </li>)}
        </ol>
        <p className="ma-ov-curse-next">{show.next ? `接下来：${name(show.next.owner)} · ${racerName(show.next.racer)}` : "接下来：本场没有可行动的选手"}</p>
      </>}
    </div>;
  } else if (show.kind === "finish") {
    body = (
      <div className="ma-ov-power finish" style={{ ["--pc" as string]: colorOf(owner(show.racer)) }}>
        <img src={`${ART}/portraits/${artId(show.racer)}.webp`} alt="" />
        <div>
          <small>{name(owner(show.racer))}</small>
          <b>🏁 {racerName(show.racer)} 第 {show.place} 个冲线！</b>
        </div>
      </div>
    );
  } else if (show.kind === "podium") {
    const at = (n: number) => show.places.find((x) => x.place === n);
    const cancelled = view.race?.index === show.race && !!view.race.cancelledBy;
    body = (
      <div className="ma-ov-podium">
        {!cancelled && <Confetti n={28} />}
        <small>第 {show.race + 1} 场 · {cancelled ? "本场取消，不发奖牌" : "颁奖"}</small>
        <div className="ma-podium">
          {[2, 1, 3].map((n) => {
            const entries = show.places.filter((x) => x.place === n);
            const pl = entries[0];
            return (
              <div key={n} className={"ma-step p" + n + (pl ? "" : " empty")} style={{ ["--pc" as string]: pl ? colorOf(pl.owner) : "#999" }}>
                <div className={"ma-step-team" + (entries.length > 1 ? " multi" : "")}>
                {entries.map((entry) => (
                  <div key={entry.racer} className="ma-step-who" style={{ ["--pc" as string]: colorOf(entry.owner) }}>
                    {n === 1 && <span className="ma-crown">👑</span>}
                    <img src={`${ART}/tokens/${artId(entry.racer)}.png`} alt="" />
                    <b>{racerName(entry.racer)}</b>
                    <small>
                      {entry.owner === me ? "你" : name(entry.owner)}
                      {n === 2 && at(1)?.racer === entry.racer && " · 军师猜中，再拿亚军"}
                    </small>
                  </div>
                ))}
                </div>
                <div className="ma-step-block">
                  <span>{n}</span>
                  {pl && <em>{pl.points ? `${entries.length > 1 ? "每人 " : ""}+${pl.points} 分` : "不计分"}</em>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  } else if (show.kind === "champion") {
    const rows = [...show.totals].sort((a, b) => b.total - a.total);
    const iWon = me !== null && show.winners.includes(me);
    body = (
      <div className="ma-ov-champion">
        <Confetti n={70} />
        <div className="ma-trophy">🏆</div>
        <small>4 场比赛全部结束 · 总冠军</small>
        <b className="ma-champ-name">
          {show.winners.map((id) => (
            <span key={id} style={{ ["--pc" as string]: colorOf(id) }}>
              {id === me ? "你" : name(id)}
            </span>
          ))}
        </b>
        <p className="ma-champ-sub">{iWon ? "恭喜你拿下总冠军！🎉" : "全场欢呼！"}</p>
        <ol className="ma-champ-rank">
          {rows.map((r, i) => (
            <li key={r.player} className={show.winners.includes(r.player) ? "win" : ""}>
              <span className="ma-dot" style={{ background: colorOf(r.player) }} />
              <i>{i + 1}</i>
              {r.player === me ? `${name(r.player)}（你）` : name(r.player)}
              <b>{r.total} 分</b>
            </li>
          ))}
        </ol>
      </div>
    );
  } else if (show.kind === "stats") {
    const awards: Array<{ icon: string; title: string; unit: string; key: "forward" | "powers" | "back" | "trips" }> = [
      { icon: "🏃", title: "跑得最远", unit: "格", key: "forward" },
      { icon: "✨", title: "技能王", unit: "次", key: "powers" },
      { icon: "↩️", title: "倒退王", unit: "格", key: "back" },
      { icon: "💫", title: "摔跤王", unit: "次", key: "trips" },
    ];
    body = (
      <div className="ma-ov-stats">
        <small>第 {show.race + 1} 场 · 本场数据</small>
        {awards.map((a, i) => {
          const max = Math.max(0, ...show.rows.map((r) => r[a.key]));
          const top = max > 0 ? show.rows.filter((r) => r[a.key] === max) : [];
          return (
            <div key={a.key} className="ma-stat-row" style={{ animationDelay: `${0.25 + i * 0.35}s` }}>
              <span className="ma-stat-icon">{a.icon}</span>
              <span className="ma-stat-title">{a.title}</span>
              {top.length ? (
                <span className="ma-stat-who">
                  {top.map((r) => (
                    <span key={r.racer} className="ma-stat-racer" style={{ ["--pc" as string]: colorOf(r.owner) }}>
                      <img src={`${ART}/portraits/${artId(r.racer)}.webp`} alt="" />
                      {racerName(r.racer)}
                      <small>{r.owner === me ? "你" : name(r.owner)}</small>
                    </span>
                  ))}
                  <b>
                    {max} {a.unit}
                  </b>
                </span>
              ) : (
                <span className="ma-stat-none">本场没有人</span>
              )}
            </div>
          );
        })}
      </div>
    );
  } else if (show.kind === "count") {
    body = (
      <div key={show.n} className={"ma-ov-count" + (show.n === 0 ? " go" : "")}>
        {show.n === 0 ? "开跑！" : show.n}
      </div>
    );
  } else if (show.kind === "start") {
    const tr = TRACKS[show.track as "mild" | "wild"];
    body = (
      <div className="ma-ov-start">
        <small>第 {show.race + 1} 场{show.finale ? " · 附加决赛" : ""}</small>
        <b>{tr?.zh ?? show.track}</b>
        {show.finale ? (
          <p>两名冲线选手从第二弯道再赛一场，胜者获得金银奖池。</p>
        ) : show.track === "wild" ? (
          <p>第二张地图：特殊赛道！停在 ★ 得 1 分，停在石头上摔倒，停在箭头上额外前进或后退。</p>
        ) : show.track === "mild" ? (
          <p>普通赛道，前两个冲线的拿奖牌。</p>
        ) : show.track === "twisty-twirl" ? (
          <p>首名选手跨过 TWIST 格时抽一张事件卡，弹窗会说明效果；本场按卡牌结果继续比赛。</p>
        ) : show.track === "whirly-world" ? (
          <p>停在彩色管道口会传送到配对的另一端；只是经过不会触发。</p>
        ) : null}
      </div>
    );
  } else {
    body = (
      <div className="ma-ov-power note" style={{ ["--pc" as string]: colorOf(owner(show.racer)) }}>
        <img src={`${ART}/portraits/${artId(show.racer)}.webp`} alt="" />
        <div>
          <b>{racerName(show.racer)}</b>
          <p>{show.text}</p>
        </div>
      </div>
    );
  }
  return (
    <div ref={overlayRef} className={"ma-overlay ov-" + show.kind} onClick={onSkip} role="status" aria-live="polite" title="点一下跳过动画">
      {body}
      <span className="ma-ov-skip">{show.kind === "champion" ? "点屏幕查看成绩" : show.kind === "podium" || show.kind === "stats" ? "点屏幕继续" : "点屏幕跳过动画"}</span>
    </div>
  );
}

/** 彩带：纯 CSS 下落，位置和颜色固定（不用随机数，重渲染不跳） */
function Confetti({ n }: { n: number }) {
  const colors = ["#e8443a", "#2f7fd8", "#f2b705", "#8a4fd6", "#1fa37a", "#f07c1e", "#ffffff"];
  return (
    <div className="ma-confetti" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const x = (i * 37 + 11) % 100;
        const delay = ((i * 53) % 100) / 60;
        const dur = 2.2 + ((i * 29) % 100) / 70;
        const rot = (i * 71) % 360;
        return (
          <i
            key={i}
            style={{
              left: `${x}%`,
              background: colors[i % colors.length],
              animationDelay: `${delay}s`,
              animationDuration: `${dur}s`,
              transform: `rotate(${rot}deg)`,
              width: i % 3 ? 8 : 12,
              height: i % 3 ? 14 : 8,
            }}
          />
        );
      })}
    </div>
  );
}

/** 六面3D骰子：落定面只取服务器结果，不生成客户端骰点。 */


/** 2D 骰子：转动时每 90ms 换一面，落定后显示服务器给的真实点数 */
function RollingDie({ seat, value, rolling }: { seat: number; value: number; rolling: boolean }) {
  const [face, setFace] = useState(1);
  useEffect(() => {
    if (!rolling) return;
    const id = setInterval(() => setFace((f) => (f % 6) + 1), 90);
    return () => clearInterval(id);
  }, [rolling]);
  return (
    <div className={"ma-bigdie" + (rolling ? " rolling" : " landed")}>
      <img src={`${ART}/dice/player-${seat}-${rolling ? face : value}.svg`} alt={rolling ? "骰子转动中" : `${value} 点`} />
    </div>
  );
}

function Final({ view, replay, isHost, connected }: { view: MAView; replay?: () => Promise<string | null>; isHost: boolean; connected: boolean }) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reopen = async () => {
    if (!replay || pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try { setError((await replay()) ?? ""); }
    finally { pending.current = false; setBusy(false); }
  };
  const rows = [...view.players].sort((a, b) => total(b.chips) - total(a.chips));
  const max = total(rows[0].chips);
  return (
    <section className="ma-stage ma-final feel-phase-in">
      <h2>最终成绩</h2>
      <ol className="feel-stagger">
        {rows.map((p, idx) => (
          <li key={p.id} style={staggerStyle(idx)} className={total(p.chips) === max ? "win feel-win-celebrate" : ""}>
            {p.name} <b><RollingNumber value={total(p.chips)} suffix=" 分" /></b>
            <small>
              {p.chips.map((c) => (c.kind === "gold" ? "🥇" : c.kind === "silver" ? "🥈" : "🥉") + c.value).join(" ")}
            </small>
          </li>
        ))}
      </ol>
      {isHost
        ? <button type="button" className="ma-go tap" data-testid="ma-replay" data-ma-party-replay={!replay || undefined}
            disabled={busy || !connected} onClick={() => void reopen()}>{busy ? "正在重开…" : "再开一局"}</button>
        : <p className="ma-muted">等待房主再开一局</p>}
      {error && <p className="ma-error" role="alert">{error}</p>}
    </section>
  );
}

function Log({ view }: { view: MAView }) {
  const entries = view.log.filter((l) => l.text).slice(-40).reverse();
  return (
    <Fold id="log" title="比赛记录" defaultOpen={!isPhone()} className="ma-log">
      <ol>
        {entries.map((l, i) => (
          <li key={view.log.length - i}>{l.text}</li>
        ))}
      </ol>
    </Fold>
  );
}
