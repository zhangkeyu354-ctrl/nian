import React, { useEffect, useMemo, useRef, useState } from "react";
import { SeatReclaimDialog } from "../SeatReclaimDialog.tsx";
import { useRoomDissolve } from "../RoomDissolve.tsx";
import { racerName, total, TRACKS, PLAYABLE_TRACKS, type TrackId, type MAView } from "../../../../packages/magical-athlete/src/index.ts";
import type { MAAfkAction, MARoomSnapshot } from "../../../../packages/shared/src/ma-protocol.ts";
import { createMARoom, savedName, useMARoom } from "./ma-net.ts";
import { ART, PLAYER_COLORS } from "./Track.tsx";
import { installAudioUnlock, musicIsOff, onMusicChange, onMutedChange, setMusicOff, setSfxMuted, sfxMuted, sfxTap, sfxYourTurn, vibrate, wantMusic } from "./sfx.ts";
import { getSpeed, setSpeed, usePlayback, type Speed } from "./playback.ts";
import { installMotionClock } from "./motion-clock.ts";
import { usePreparedArt } from "./art-cache.ts";
import { Medal, Overlay, TwistReveal } from "./Show.tsx";
import { CardSheet, flatBoard, LogSheet, Players, portraitUrl, RaceTable, setFlatBoard, Sheet } from "./Table.tsx";
import { tokenUrl } from "./Arena.tsx";
import { Choose, Draft } from "./Pick.tsx";
import { BOARD3 } from "./board3.ts";
import { RollingNumber, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import "./ma.css";
import "./table.css";

export { Overlay, TwistReveal } from "./Show.tsx";

const roomFromUrl = () => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? null;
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
          <p>2–8 名玩家各自选秀怪咖选手，比四场赛跑。掷骰子、放技能、把别人绊倒，前两个冲线的拿奖牌。</p>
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
    {!token && snap?.mySeat && snap.stage === "lobby" && snap.players.some(player => player.playerId === snap.mySeat && player.host) && <section className="ma-panel">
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
            {token ? "这局结束后会自动回到房间，语音不受影响。" : "你的座位已由人机接替，本局无法再操作。"}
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
    : <Game snap={snap} view={snap.view} send={net.send} afk={net.afk} connected={net.connected} partyHost={partyHost} replay={token ? undefined : () => net.lobby({ type: "REOPEN" })} dissolve={!token && snap.players.some((p) => p.playerId === snap.mySeat && p.host) ? dissolve : undefined} />);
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
      <section className="ma-panel ma-schedule-panel">
        <h2>四场赛程和奖牌分</h2>
        <p className="ma-muted">{host ? "点地图换赛道，可以重复；分值也能改。" : "由房主安排。"}</p>
        <ol className="mg-plan">
          {schedule.map((selected, i) => (
            <li key={i}>
              <div className="mg-plan-top"><b>第 {i + 1} 场</b>
                {(["gold", "silver"] as const).map((k) => <label key={k}><Medal kind={k} size={20} /><input type="number" inputMode="numeric" min={0} max={20} disabled={!host} aria-label={`第 ${i + 1} 场${k === "gold" ? "金牌" : "银牌"}分值`} value={points[i][k]}
                  onChange={(e) => { const next = points.map((x, j) => (j === i ? { ...x, [k]: Number(e.target.value) } : x)); setPoints(next); void run({ type: "SET_POINTS", points: next }); }} /></label>)}
              </div>
              <div className="mg-plan-maps" role="group" aria-label={`第 ${i + 1} 场地图`}>
                {mapIds.map((id) => <button key={id} type="button" aria-pressed={selected === id} data-testid={`ma-track-${i + 1}-${id}`} disabled={!host || !PLAYABLE_TRACKS.includes(id)}
                  onClick={() => void run({ type: "SET_SCHEDULE", schedule: schedule.map((v, j) => (j === i ? id : v)) as TrackId[] })}>
                  <i style={{ backgroundImage: `url(${BOARD3.get(id)!.src.replace(".webp", "-mobile.webp")})` }} />{TRACKS[id].zh}</button>)}
              </div>
            </li>
          ))}
        </ol>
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
              ["draft", "轮流选秀", "翻开一排选手，大家来回轮流挑，每人挑 4 名。"],
              ["random", "随机发", "不选秀，系统直接给每人随机发 4 名，全场不会有人拿到同一名选手。"],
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
        <p className="ma-muted">共 4 场，每场每人派 1 名上场（2 人局也一样）。<a href={`${ART}/docs/skillbook.pdf`} target="_blank" rel="noreferrer">原版技能书（PDF）</a></p>
      </section>
      {error && (
        <p className="ma-error" role="alert">
          {error}
        </p>
      )}
      {host ? (
        <button className="ma-go mg-startbar" data-testid="ma-start" disabled={snap.players.length < 2} onClick={() => run({ type: "START" })}>
          {snap.players.length < 2 ? "还差 1 人才能开始" : snap.deal === "random" ? "人齐了，随机发选手" : "人齐了，开始选秀"}
        </button>
      ) : (
        <p className="ma-wait mg-startbar">等房主开始</p>
      )}
    </main>
  );
}

// ---------------------------------------------------------------- 游戏中
type Send = ReturnType<typeof useMARoom>["send"];

export function Game({ snap, view, send, afk, connected, replay, partyHost, dissolve }: { snap: MARoomSnapshot; view: MAView; send: Send; afk: (a: MAAfkAction) => Promise<string | null>; connected: boolean; replay?: () => Promise<string | null>; partyHost?: boolean; dissolve?: ReturnType<typeof useRoomDissolve> }) {
  const me = snap.mySeat, root = useRef<HTMLElement>(null);
  useEffect(() => { wantMusic(true); return () => wantMusic(false); }, []);
  useEffect(() => (root.current ? installMotionClock(root.current) : undefined), []);
  usePreparedArt(view, me);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [card, setCard] = useState<string | null>(null);
  const [sheet, setSheet] = useState<null | "menu" | "log">(null);
  const [afkTarget, setAfkTarget] = useState<string | null>(null);
  const [flat, setFlat] = useState(flatBoard);
  const colorOf = useMemo(() => { const m = new Map(view.seats.map((id, i) => [id, PLAYER_COLORS[i % PLAYER_COLORS.length]])); return (id: string) => m.get(id) ?? "#888"; }, [view.seats]);
  const name = (id: string) => view.players.find((p) => p.id === id)?.name ?? id;
  const act = async (c: Parameters<Send>[0]) => {
    if (sending) return;
    setSending(true);
    const err = await send(c);
    setSending(false);
    setError(err ?? "");
    if (err) vibrate([30, 40, 30]);
  };
  useEffect(() => setError(""), [snap.version]);
  const pb = usePlayback(view);
  const mine = view.players.find((p) => p.id === me);
  // 轮到你：响一声、震一下（动画播完才算）
  const myTurn = !!me && !pb.busy && ((view.phase === "draft" && view.draft?.order[view.draft.step] === me) || (view.phase === "choose" && !!mine && !mine.choices.length) || (view.phase === "race" && view.pending?.player === me));
  useTurnAlert(myTurn, { sound: false });
  const was = useRef(false);
  useEffect(() => { if (myTurn && !was.current) sfxYourTurn(); was.current = myTurn; }, [myTurn]);
  // 比赛刚结束时，等冲线、颁奖演完再切到下一个画面
  const race = pb.race ?? view.race, racing = !!race && (view.phase === "race" || pb.busy);
  const isHost = snap.players.some((p) => p.playerId === me && p.host), canAfk = !!me && view.phase !== "over";
  const vote = snap.vote ?? null;
  const runAfk = async (action: MAAfkAction) => { setError(""); const err = await afk(action); if (err) setError(err); else setAfkTarget(null); };
  const target = afkTarget ? snap.players.find((p) => p.playerId === afkTarget) : null;
  const voteNeed = (id: string) => Math.max(1, Math.floor(snap.players.filter((p) => !p.bot && p.playerId !== id).length / 2) + 1);
  const targetRacer = target && race && !race.over ? race.tokens.find((t) => t.owner === target.playerId) : undefined;
  const raceNow = racing ? race : null, full = !!pb.show && ["podium", "stats", "champion"].includes(pb.show.kind);
  const stage = { view: { race: race, seats: view.seats }, name, colorOf, me, onSkip: pb.skip, team: (id: string) => view.players.find((p) => p.id === id)?.hand ?? [] };
  const title = raceNow ? `第 ${raceNow.index + 1} 场 · ${TRACKS[raceNow.track].zh}${raceNow.finale ? " · 决赛" : ""}` : view.phase === "over" ? "最终成绩" : `房间 ${snap.code}`;
  return (
    <main ref={root} className={"mg-game ma-game phase-" + view.phase + (sending ? " is-sending" : "") + (raceNow ? " racing" : "")} onPointerDownCapture={(e) => { const b = (e.target as Element).closest<HTMLButtonElement>("button"); if (b && !b.disabled) sfxTap(); }}>
      <div className="mg-bar">
        <a className="mg-back" href="/" aria-label="回大厅">大厅</a>
        <b>{title}</b>
        {!connected && <span className="mg-off">重新连接中</span>}
        <button type="button" className="mg-chip" data-testid="ma-menu" onClick={() => setSheet("menu")}>菜单</button>
      </div>
      {view.phase !== "over" || racing ? <Players view={view} race={raceNow} me={me} colorOf={colorOf} scores={pb.scores} busy={pb.busy} roomPlayers={snap.players} onTap={setAfkTarget}
        active={raceNow ? (pb.busy ? (pb.moving[0] ?? (pb.show && "racer" in pb.show ? pb.show.racer : null)) && raceNow.tokens.find((t) => t.racer === (pb.moving[0] ?? (pb.show as { racer: string }).racer))?.owner || null : view.pending?.player ?? null) : view.phase === "draft" ? view.draft!.order[view.draft!.step] : null} /> : null}
      {vote && (
        <div className="mg-vote ma-afk-vote" role="status">
          {vote.target === me ? <><span>大家觉得你可能挂机了</span><button type="button" className="mg-go" onClick={() => void runAfk({ type: "VOTE_NO" })}>我还在！</button></>
            : <><span>{name(vote.by)} 提议让人机接替 {name(vote.target)}（{vote.yes.length}/{vote.need}）</span>
              {vote.by === me ? <button type="button" className="mg-quiet" onClick={() => void runAfk({ type: "VOTE_NO" })}>撤回</button> : vote.yes.includes(me ?? "") ? <button type="button" className="mg-quiet" onClick={() => void runAfk({ type: "VOTE_NO" })}>改为不同意</button> : me ? <button type="button" className="mg-go" onClick={() => void runAfk({ type: "VOTE_KICK", target: vote.target })}>同意</button> : null}</>}
        </div>
      )}
      {error && <p className="mg-error ma-error" role="alert">{error}</p>}
      {raceNow ? <RaceTable view={view} race={raceNow} me={me} name={name} colorOf={colorOf} act={(value) => void act({ type: "ANSWER", value })} sending={sending} pb={pb} openCard={setCard} flat={flat} overlay={pb.show && !pb.twistShow && !full ? <Overlay show={pb.show} {...stage} /> : null} />
        : view.phase === "draft" ? <Draft view={view} me={me} name={name} colorOf={colorOf} act={(c) => void act(c)} sending={sending} onZoom={setCard} />
        : view.phase === "choose" ? <Choose view={view} me={me} act={(c) => void act(c)} sending={sending} onZoom={setCard} />
        : <Final view={view} me={me} colorOf={colorOf} replay={replay} isHost={partyHost ?? isHost} connected={connected} onLog={() => setSheet("log")} />}
      {full && <Overlay key={pb.show!.kind} show={pb.show!} {...stage} />}
      {pb.twistShow && <TwistReveal card={pb.twistShow.card} racer={pb.twistShow.racer} onDone={pb.dismissTwist} />}
      {card && <CardSheet id={card} onClose={() => setCard(null)} />}
      {sheet === "log" && <LogSheet view={view} onClose={() => setSheet(null)} />}
      {sheet === "menu" && (
        <Sheet title={`房间 ${snap.code}`} onClose={() => setSheet(null)} testid="ma-menu-sheet">
          <div className="mg-menu">
            <SpeedPick /><Switches />
            <div className="mg-row"><span>赛道画面</span><div className="mg-seg" role="group" aria-label="赛道画面">{([["立体", false], ["平面", true]] as const).map(([t, v]) => <button key={t} type="button" data-testid={v ? "ma-flat-on" : "ma-flat-off"} aria-pressed={flat === v} onClick={() => { setFlat(v); setFlatBoard(v); }}>{t}</button>)}</div></div>
            <button type="button" className="mg-quiet" data-testid="ma-open-log" onClick={() => setSheet("log")}>看比赛记录</button>
            <a className="mg-quiet" href={`${ART}/docs/skillbook.pdf`} target="_blank" rel="noreferrer">原版技能书（PDF）</a>
            <h3>怎么玩</h3>
            <p>每场每人派一名选手，轮流掷骰往前跑，路上谁的技能条件到了就发动。前两个越过第 29 格的拿金牌和银牌，四场加起来分数最高的赢。摔倒的选手下回合只能爬起来，不能跑。</p>
            {dissolve && <button type="button" className="mg-danger" disabled={dissolve.busy} onClick={dissolve.dissolve}>解散房间</button>}
            {dissolve?.error && <p role="alert">{dissolve.error}</p>}
          </div>
        </Sheet>
      )}
      {target && (
        <Sheet title={target.name} onClose={() => setAfkTarget(null)} testid="ma-player-sheet">
          <div className="mg-player">
            <ul>{view.players.find((p) => p.id === target.playerId)?.hand.map((id) => { const used = view.players.find((p) => p.id === target.playerId)!.used.includes(id), on = targetRacer?.racer === id; return <li key={id} className={on ? "on" : used ? "used" : ""}><button type="button" onClick={() => { setAfkTarget(null); setCard(id); }}><img src={portraitUrl(id)} alt="" /><b>{racerName(id)}</b><small>{on ? "正在跑" : used ? "跑过了" : "还没上场"}</small></button></li>; })}</ul>
            {canAfk && target.playerId !== me && !target.bot && <div className="ma-afk-sheet"><p>{isHost ? "他要是挂机了，可以让人机替他打完这局。" : "他要是挂机了，可以投票让人机接替，过半通过。"}</p>
              {isHost ? <button type="button" className="mg-danger ma-afk-btn-danger" onClick={() => void runAfk({ type: "TAKEOVER", target: target.playerId })}>让人机接替他</button>
                : <button type="button" className="mg-danger ma-afk-btn-danger" onClick={() => void runAfk({ type: "VOTE_KICK", target: target.playerId })}>发起投票（需要 {voteNeed(target.playerId)} 票）</button>}</div>}
          </div>
        </Sheet>
      )}
    </main>
  );
}

/** 动画速度：只影响自己的手机 */
function SpeedPick() {
  const [s, setS] = useState<Speed>(getSpeed);
  return <div className="mg-row"><span>动画速度</span><div className="mg-seg" role="group" aria-label="动画速度" data-testid="ma-speed">{([["slow", "慢"], ["normal", "正常"], ["fast", "快"]] as const).map(([k, t]) => <button key={k} type="button" aria-pressed={s === k} data-testid={"ma-speed-" + k} onClick={() => { setSpeed(k); setS(k); }}>{t}</button>)}</div></div>;
}
function Switches() {
  const [off, setOff] = useState(musicIsOff), [m, setM] = useState(sfxMuted);
  useEffect(() => onMusicChange(setOff), []);
  useEffect(() => onMutedChange(setM), []);
  return <>
    <div className="mg-row"><span>声音</span><div className="mg-seg"><button type="button" aria-pressed={!m} data-testid="ma-sound" onClick={() => setSfxMuted(!m)}>{m ? "已关" : "已开"}</button></div></div>
    <div className="mg-row"><span>背景音乐</span><div className="mg-seg"><button type="button" aria-pressed={!off && !m} data-testid="ma-music" onClick={() => setMusicOff(!off)}>{off ? "已关" : "已开"}</button></div></div>
  </>;
}

function Final({ view, me, colorOf, replay, isHost, connected, onLog }: { view: MAView; me: string | null; colorOf: (id: string) => string; replay?: () => Promise<string | null>; isHost: boolean; connected: boolean; onLog: () => void }) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const reopen = async () => {
    if (!replay || pending.current) return;
    pending.current = true; setBusy(true); setError("");
    try { setError((await replay()) ?? ""); } finally { pending.current = false; setBusy(false); }
  };
  const rows = [...view.players].sort((a, b) => total(b.chips) - total(a.chips)), place = (v: number) => 1 + rows.filter((r) => total(r.chips) > v).length;
  const races = view.settings.schedule.slice(0, view.settings.races);
  return (
    <section className="mg-final ma-final">
      <div className="mg-final-top"><Medal kind="cup" size={84} /><h1 className="mg-names">{rows.filter((p) => place(total(p.chips)) === 1).map((p) => p.name).join("、")} 夺冠</h1></div>
      <ol className={rows.length > 4 ? "many" : ""}>
        {rows.map((p, i) => {
          const v = total(p.chips);
          return <li key={p.id} className={(place(v) === 1 ? "win" : "") + (p.id === me ? " me" : "")} style={{ "--pc": colorOf(p.id), "--i": i } as React.CSSProperties}>
            <i>{place(v)}</i>
            <div><b>{p.name}</b><ul>{races.map((_, r) => {
              const got = p.chips.filter((c) => c.race === r), best = got.find((c) => c.kind === "gold") ?? got.find((c) => c.kind === "silver"), n = got.reduce((x, c) => x + c.value, 0), ran = p.used.length === races.length ? p.used[r] : undefined;
              return <li key={r} aria-label={`第 ${r + 1} 场${ran ? `，${racerName(ran)}` : ""}，${n} 分`}>{ran && <img src={tokenUrl(ran)} alt="" />}<small className={n ? "" : "zero"}>{best && <Medal kind={best.kind} size={18} />}{n > 0 ? `+${n}` : n}</small></li>;
            })}</ul></div>
            <strong><RollingNumber value={v} suffix=" 分" /></strong>
          </li>;
        })}
      </ol>
      <div className="mg-final-acts">
        <button type="button" className="mg-quiet" onClick={onLog}>比赛记录</button>
        {isHost ? <button type="button" className="mg-go" data-testid="ma-replay" data-ma-party-replay={!replay || undefined} disabled={busy || !connected} onClick={() => void reopen()}>{busy ? "正在重开" : "再开一局"}</button> : <p>等房主再开一局</p>}
      </div>
      {error && <p className="mg-error" role="alert">{error}</p>}
    </section>
  );
}
